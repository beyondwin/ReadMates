package com.readmates.admin.operations.adapter.out.persistence

import com.readmates.admin.operations.application.model.AdminOperationCase
import com.readmates.admin.operations.application.model.AdminOperationCaseState
import com.readmates.admin.operations.application.model.AdminOperationSignal
import com.readmates.admin.operations.application.model.AdminOperationSignalBatch
import com.readmates.admin.operations.application.model.AdminOperationSourceStatus
import com.readmates.admin.operations.application.model.AdminOperationSourceType
import com.readmates.shared.db.dbString
import com.readmates.shared.db.toUtcLocalDateTime
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Component
import java.time.OffsetDateTime
import java.util.UUID

@Component
internal class AdminOperationCaseJdbcReconciler(
    private val jdbcTemplate: JdbcTemplate,
    private val reader: AdminOperationCaseJdbcReader,
    private val events: AdminOperationCaseEventJdbcAppender,
) {
    fun reconcile(
        batch: AdminOperationSignalBatch,
        now: OffsetDateTime,
    ): List<AdminOperationCase> {
        if (
            batch.status == AdminOperationSourceStatus.UNAVAILABLE ||
            batch.status == AdminOperationSourceStatus.DISABLED
        ) {
            return emptyList()
        }
        // Closing scans write freshness in this transaction. Serialize refreshes for
        // this source before taking any case locks, including an empty authoritative batch.
        val superseded =
            jdbcTemplate
                .query(
                    """
                    select timestampdiff(microsecond, ?, last_successful_at) > 1 as superseded
                    from admin_operation_source_status where source_type = ? for update
                    """.trimIndent(),
                    { rs, _ -> rs.getBoolean("superseded") },
                    batch.generatedAt.toUtcLocalDateTime(),
                    batch.sourceType.name,
                ).firstOrNull() == true
        if (batch.sourceType == AdminOperationSourceType.CLOSING_RISK && superseded) return emptyList()
        val signals =
            batch.signals
                .onEach { require(it.sourceType == batch.sourceType) { "Signal source must match its batch" } }
                .associateBy { it.sourceKey }
                .values
        val reconciled = signals.chunked(LOCK_BATCH_SIZE).flatMap { reconcilePage(it, now) }
        if (batch.status == AdminOperationSourceStatus.AVAILABLE && batch.authoritative) {
            resolveMissing(
                batch.sourceType,
                batch.clearedSourceKeys,
                signals.mapTo(mutableSetOf()) { it.sourceKey },
                batch.generatedAt,
                now,
            )
        }
        return reconciled
    }

    private fun reconcilePage(
        signals: List<AdminOperationSignal>,
        now: OffsetDateTime,
    ): List<AdminOperationCase> {
        val locked = lockPage(signals)
        val bulk =
            if (signals.first().sourceType == AdminOperationSourceType.CLOSING_RISK && signals.size > 1) {
                refreshClosingPage(signals, locked, now)
            } else {
                emptyMap()
            }
        val refreshed = mutableListOf<AdminOperationCase>()
        val result =
            signals.map { signal ->
                bulk[signal.sourceKey]?.let { return@map it }
                val current = locked[signal.sourceKey]
                if (current != null && current.canRefreshTimeOnly(signal)) {
                    current.copy(lastObservedAt = signal.observedAt).also { refreshed.add(it) }
                } else {
                    reconcileSignal(signal, current, now)
                }
            }
        refreshed.groupBy { it.lastObservedAt }.forEach { (time, rows) ->
            val parameters = listOf<Any>(time.toUtcLocalDateTime()) + rows.map { it.id.dbString() }
            jdbcTemplate.update(
                "update admin_operation_cases set last_observed_at = ? where id in (${rows.joinToString { "?" }})",
                *parameters.toTypedArray(),
            )
        }
        return result
    }

    private fun lockPage(signals: List<AdminOperationSignal>): Map<String, AdminOperationCase> =
        reader
            .queryCases(
                """
                select * from admin_operation_cases force index (admin_operation_cases_source_identity_uk)
                where source_type = ? and source_key in (${signals.joinToString { "?" }})
                order by source_key for update
                """.trimIndent(),
                listOf(signals.first().sourceType.name) + signals.map { it.sourceKey },
            ).associateBy { it.sourceKey }

    private fun refreshClosingPage(
        signals: List<AdminOperationSignal>,
        locked: Map<String, AdminOperationCase>,
        now: OffsetDateTime,
    ): Map<String, AdminOperationCase> {
        val additions = signals.filterNot { it.sourceKey in locked }
        val reopens =
            signals.filter { signal ->
                val row = locked[signal.sourceKey]
                row?.state == AdminOperationCaseState.RESOLVED &&
                    row.resolvedAt?.let { signal.observedAt.isAfter(it) } == true &&
                    row.matchesNewerSignal(signal)
            }
        if (additions.isEmpty() && reopens.isEmpty()) return emptyMap()
        val ids = additions.associate { it.sourceKey to UUID.randomUUID() }
        if (additions.isNotEmpty()) insertRows(additions, ids)
        reopens.groupBy { it.observedAt }.forEach { (time, group) ->
            val cases = group.map { locked.getValue(it.sourceKey) }
            val args = listOf<Any>(time.toUtcLocalDateTime()) + cases.map { it.id.dbString() }
            val count =
                jdbcTemplate.update(
                    """
                    update admin_operation_cases
                    set state='OPEN', acknowledged_at=null, snoozed_until=null, resolved_at=null, resolution_code=null,
                        last_observed_at=?, reopen_count=reopen_count+1, version=version+1
                    where state='RESOLVED' and id in (${cases.joinToString { "?" }})
                    """.trimIndent(),
                    *args.toTypedArray(),
                )
            check(count == cases.size)
            events.appendAutomatic(cases, AdminOperationCaseState.OPEN, SIGNAL_REOPENED, now)
        }
        val updated = lockPage(additions + reopens)
        val created = additions.map { updated.getValue(it.sourceKey) }.filter { it.id == ids[it.sourceKey] }
        events.appendAutomatic(created, AdminOperationCaseState.OPEN, SIGNAL_OPENED, now)
        return updated.filterValues { it.sourceKey !in ids || ids[it.sourceKey] == it.id }
    }

    private fun AdminOperationCase.canRefreshTimeOnly(signal: AdminOperationSignal): Boolean =
        (state == AdminOperationCaseState.OPEN || state == AdminOperationCaseState.ACKNOWLEDGED) && matchesNewerSignal(signal)

    private fun AdminOperationCase.matchesNewerSignal(signal: AdminOperationSignal): Boolean =
        signal.observedAt.isAfter(lastObservedAt) &&
            clubId == signal.clubId && severity == signal.severity && impactCount == signal.impactCount &&
            summaryCode == signal.summaryCode && detailHref == signal.detailHref &&
            closingSessionNumber == signal.closingSessionNumber

    private fun reconcileSignal(
        signal: AdminOperationSignal,
        current: AdminOperationCase?,
        now: OffsetDateTime,
    ): AdminOperationCase {
        val insertion = if (current == null) insertSignal(signal) else null
        val locked = current ?: lockBySourceIdentity(signal.sourceType, signal.sourceKey)
        return when {
            insertion?.inserted == true -> {
                events.append(
                    caseId = insertion.caseId,
                    fromState = null,
                    toState = AdminOperationCaseState.OPEN,
                    action = null,
                    actorAdminId = null,
                    reasonCode = SIGNAL_OPENED,
                    occurredAt = now,
                    caseVersion = 0,
                )
                locked
            }
            locked.sourceType == AdminOperationSourceType.CLOSING_RISK &&
                locked.resolvedAt?.let { !signal.observedAt.isAfter(it) } == true -> locked
            signal.observedAt.isBefore(locked.lastObservedAt) -> locked
            signal.observedAt.isEqual(locked.lastObservedAt) ->
                reconcileExisting(
                    locked = locked,
                    signal = AdminOperationSignalProjectionOrder.preferred(locked, signal),
                    now = now,
                    mayReopen = false,
                )
            else -> reconcileExisting(locked, signal, now, mayReopen = true)
        }
    }

    private fun insertSignal(signal: AdminOperationSignal): CaseInsertion {
        val caseId = UUID.randomUUID()
        val inserted = insertRows(listOf(signal), mapOf(signal.sourceKey to caseId)) == 1
        return CaseInsertion(caseId, inserted)
    }

    private fun insertRows(
        signals: List<AdminOperationSignal>,
        ids: Map<String, UUID>,
    ): Int {
        val parameters =
            signals.flatMap { signal ->
                listOf<Any?>(
                    ids.getValue(signal.sourceKey).dbString(),
                    signal.sourceType.name,
                    signal.sourceKey,
                    signal.clubId?.dbString(),
                    signal.severity.name,
                    signal.summaryCode,
                    signal.observedAt.toUtcLocalDateTime(),
                    signal.observedAt.toUtcLocalDateTime(),
                    signal.impactCount,
                    signal.detailHref,
                    signal.closingSessionNumber,
                )
            }
        return jdbcTemplate.update(
            """
            insert ignore into admin_operation_cases (
              id, source_type, source_key, club_id, state, severity, safe_summary_code,
              first_observed_at, last_observed_at, reopen_count, version, impact_count, detail_href, closing_session_number
            )
            values ${signals.joinToString { "(?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, 0, 0, ?, ?, ?)" }}
            """.trimIndent(),
            *parameters.toTypedArray(),
        )
    }

    private fun reconcileExisting(
        locked: AdminOperationCase,
        signal: AdminOperationSignal,
        now: OffsetDateTime,
        mayReopen: Boolean,
    ): AdminOperationCase {
        val reopensResolved = mayReopen && locked.state == AdminOperationCaseState.RESOLVED
        val reopensExpiredSnooze =
            mayReopen &&
                locked.state == AdminOperationCaseState.SNOOZED &&
                locked.snoozedUntil?.let { !it.isAfter(now) } == true
        val reopens = reopensResolved || reopensExpiredSnooze
        updateProjection(locked, signal, reopens, reopensResolved)
        val updated = requireNotNull(reader.get(locked.id))
        if (reopens) {
            events.append(
                caseId = locked.id,
                fromState = locked.state,
                toState = AdminOperationCaseState.OPEN,
                action = null,
                actorAdminId = null,
                reasonCode = SIGNAL_REOPENED,
                occurredAt = now,
                caseVersion = updated.version,
            )
        }
        return updated
    }

    private fun updateProjection(
        locked: AdminOperationCase,
        signal: AdminOperationSignal,
        reopens: Boolean,
        reopensResolved: Boolean,
    ) {
        jdbcTemplate.update(
            """
            update admin_operation_cases
            set club_id = ?,
                state = ?,
                severity = ?,
                safe_summary_code = ?,
                last_observed_at = ?,
                acknowledged_at = case when ? then null else acknowledged_at end,
                snoozed_until = ?,
                resolved_at = ?,
                resolution_code = case when ? then null else resolution_code end,
                reopen_count = reopen_count + ?,
                version = version + ?,
                impact_count = ?,
                detail_href = ?,
                closing_session_number = ?
            where id = ?
            """.trimIndent(),
            signal.clubId?.dbString(),
            if (reopens) AdminOperationCaseState.OPEN.name else locked.state.name,
            signal.severity.name,
            signal.summaryCode,
            signal.observedAt.toUtcLocalDateTime(),
            reopens,
            if (reopens) null else locked.snoozedUntil?.toUtcLocalDateTime(),
            if (reopens) null else locked.resolvedAt?.toUtcLocalDateTime(),
            reopens,
            if (reopensResolved) 1 else 0,
            if (reopens) 1 else 0,
            signal.impactCount,
            signal.detailHref,
            signal.closingSessionNumber,
            locked.id.dbString(),
        )
    }

    private fun resolveMissing(
        sourceType: AdminOperationSourceType,
        clearedKeys: Set<String>?,
        activeKeys: Set<String>,
        generatedAt: OffsetDateTime,
        now: OffsetDateTime,
    ) {
        val missing =
            reader
                .queryCases(
                    """
                    select *
                    from admin_operation_cases force index (admin_operation_cases_source_identity_uk)
                    where source_type = ? and state <> 'RESOLVED'
                    for update
                    """.trimIndent(),
                    listOf(sourceType.name),
                ).filterNot { it.sourceKey in activeKeys || !it.lastObservedAt.isBefore(generatedAt) }
        val excluded =
            if (sourceType == AdminOperationSourceType.CLOSING_RISK && clearedKeys != null) {
                missing.filterNot { it.sourceKey in clearedKeys }.map { it.id }.toSet()
            } else {
                emptySet()
            }
        val suspended = suspendedClosingCases(excluded)
        missing
            .groupBy { candidate ->
                when (candidate.id) {
                    in suspended -> "CLOSING_CLUB_SUSPENDED"
                    in excluded -> "CLOSING_OUT_OF_SCOPE"
                    else -> SIGNAL_CLEARED
                }
            }.forEach { (reason, rows) ->
                rows.chunked(LOCK_BATCH_SIZE).forEach { page ->
                    if (sourceType == AdminOperationSourceType.CLOSING_RISK && page.size > 1) {
                        resolveLockedPage(page, now, reason)
                    } else {
                        page.forEach { resolveCandidate(it, now, reason) }
                    }
                }
            }
    }

    private fun resolveLockedPage(
        rows: List<AdminOperationCase>,
        now: OffsetDateTime,
        reason: String,
    ) {
        val args = listOf<Any>(now.toUtcLocalDateTime(), reason) + rows.map { it.id.dbString() }
        val updated =
            jdbcTemplate.update(
                """
                update admin_operation_cases
                set state='RESOLVED', snoozed_until=null, resolved_at=?, resolution_code=?, version=version+1
                where state<>'RESOLVED' and id in (${rows.joinToString { "?" }})
                """.trimIndent(),
                *args.toTypedArray(),
            )
        check(updated == rows.size)
        events.appendAutomatic(rows, AdminOperationCaseState.RESOLVED, reason, now)
    }

    private fun suspendedClosingCases(excluded: Set<UUID>): Set<UUID> =
        excluded.chunked(LOCK_BATCH_SIZE).flatMapTo(mutableSetOf()) { ids ->
            val placeholders = ids.joinToString(",") { "?" }
            jdbcTemplate.query(
                """
                select a.id from admin_operation_cases a
                join clubs c on c.id=a.club_id and c.status='SUSPENDED'
                join sessions s on s.id=substring_index(a.source_key, ':', -1) and s.club_id=c.id
                where a.id in ($placeholders) and s.state in ('CLOSED','PUBLISHED')
                """.trimIndent(),
                { rs, _ -> UUID.fromString(rs.getString("id")) },
                *ids.map { it.dbString() }.toTypedArray(),
            )
        }

    private fun resolveCandidate(
        candidate: AdminOperationCase,
        now: OffsetDateTime,
        reason: String,
    ) {
        val updated =
            jdbcTemplate.update(
                """
                update admin_operation_cases
                set state = 'RESOLVED',
                    snoozed_until = null,
                    resolved_at = ?,
                    resolution_code = ?,
                    version = version + 1
                where id = ? and version = ?
                """.trimIndent(),
                now.toUtcLocalDateTime(),
                reason,
                candidate.id.dbString(),
                candidate.version,
            )
        if (updated == 1) {
            events.append(
                caseId = candidate.id,
                fromState = candidate.state,
                toState = AdminOperationCaseState.RESOLVED,
                action = null,
                actorAdminId = null,
                reasonCode = reason,
                occurredAt = now,
                caseVersion = candidate.version + 1,
            )
        }
    }

    private fun lockBySourceIdentity(
        sourceType: AdminOperationSourceType,
        sourceKey: String,
    ): AdminOperationCase =
        reader
            .queryCases(
                """
                select *
                from admin_operation_cases
                where source_type = ? and source_key = ?
                for update
                """.trimIndent(),
                listOf(sourceType.name, sourceKey),
            ).single()

    private data class CaseInsertion(
        val caseId: UUID,
        val inserted: Boolean,
    )

    private companion object {
        const val LOCK_BATCH_SIZE = 200
        const val SIGNAL_OPENED = "SIGNAL_OPENED"
        const val SIGNAL_REOPENED = "SIGNAL_REOPENED"
        const val SIGNAL_CLEARED = "SIGNAL_CLEARED"
    }
}
