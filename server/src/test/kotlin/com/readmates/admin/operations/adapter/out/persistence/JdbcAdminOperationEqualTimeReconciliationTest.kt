package com.readmates.admin.operations.adapter.out.persistence

import com.readmates.admin.operations.application.model.AdminOperationAction
import com.readmates.admin.operations.application.model.AdminOperationCaseFilter
import com.readmates.admin.operations.application.model.AdminOperationCaseState
import com.readmates.admin.operations.application.model.AdminOperationSeverity
import com.readmates.admin.operations.application.model.AdminOperationSignal
import com.readmates.admin.operations.application.model.AdminOperationSignalBatch
import com.readmates.admin.operations.application.model.AdminOperationSourceFreshness
import com.readmates.admin.operations.application.model.AdminOperationSourceStatus
import com.readmates.admin.operations.application.model.AdminOperationSourceType
import com.readmates.admin.operations.application.model.AdminOperationTransitionCommand
import com.readmates.admin.operations.application.port.out.AdminOperationCaseUpdateResult
import com.readmates.shared.paging.PageRequest
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.test.context.jdbc.Sql
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID
import java.util.concurrent.CyclicBarrier
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

private const val EQUAL_TIME_ACTOR_ID = "00000000-0000-0000-0000-00000000a201"
private const val EQUAL_TIME_CLEANUP_SQL = """
    delete from admin_operation_case_events;
    delete from admin_operation_cases;
    delete from admin_operation_source_status;
    delete from platform_admins where user_id = '$EQUAL_TIME_ACTOR_ID';
    delete from users where id = '$EQUAL_TIME_ACTOR_ID';
"""

@SpringBootTest(properties = ["spring.flyway.locations=classpath:db/mysql/migration,classpath:db/mysql/dev"])
@Sql(statements = [EQUAL_TIME_CLEANUP_SQL], executionPhase = Sql.ExecutionPhase.BEFORE_TEST_METHOD)
@Sql(statements = [EQUAL_TIME_CLEANUP_SQL], executionPhase = Sql.ExecutionPhase.AFTER_TEST_METHOD)
@Tag("integration")
class JdbcAdminOperationEqualTimeReconciliationTest(
    @param:Autowired private val adapter: JdbcAdminOperationCaseAdapter,
    @param:Autowired private val jdbcTemplate: JdbcTemplate,
) : ReadmatesMySqlIntegrationTestSupport() {
    @Test
    fun `concurrent list refreshes reuse open cases regardless of signal order`() {
        val now = instant(hour = 5)
        val first = signal(sourceKey = "delivery-backlog:first", observedAt = now)
        val second = signal(sourceKey = "delivery-backlog:second", observedAt = now)
        adapter.recordSourceFreshness(
            AdminOperationSourceFreshness(first.sourceType, AdminOperationSourceStatus.AVAILABLE, now, now, true),
        )
        val opened = adapter.reconcile(batch(first, second), now)
        val start = CyclicBarrier(2)
        Executors.newFixedThreadPool(2).use { pool ->
            val results =
                listOf(batch(first, second), batch(second, first)).map { signals ->
                    pool.submit<List<UUID>> {
                        List(5) {
                            start.await(5, TimeUnit.SECONDS)
                            adapter.reconcile(signals, now).map { it.id }
                        }.last()
                    }
                }
            results.forEach { result ->
                assertThat(result.get(20, TimeUnit.SECONDS)).containsExactlyInAnyOrderElementsOf(opened.map { it.id })
            }
        }
        opened.forEach { assertThat(adapter.history(it.id, 10)).hasSize(1) }
    }

    @Test
    fun `a failed closing write rolls back the freshness watermark`() {
        val type = AdminOperationSourceType.CLOSING_RISK
        val first = AdminOperationSourceFreshness(type, AdminOperationSourceStatus.AVAILABLE, instant(1), instant(1), true)
        adapter.recordSourceFreshness(first)
        val later = first.copy(generatedAt = instant(2), lastSuccessfulAt = instant(2))
        val mismatched = batch(signal(observedAt = instant(2))).copy(sourceType = type)
        org.junit.jupiter.api.assertThrows<IllegalArgumentException> {
            adapter.commitClosingScan(later, mismatched, instant(2))
        }
        assertThat(adapter.sourceFreshness().single { it.sourceType == type }.lastSuccessfulAt).isEqualTo(instant(1))
    }

    @Test
    fun `a rejected closing number on page three leaves no cases or events from earlier pages`() {
        val type = AdminOperationSourceType.CLOSING_RISK
        val first = AdminOperationSourceFreshness(type, AdminOperationSourceStatus.AVAILABLE, instant(1), instant(1), true)
        adapter.recordSourceFreshness(first)
        val later = first.copy(generatedAt = instant(2), lastSuccessfulAt = instant(2))
        val items =
            (1..402).map { number ->
                signal("closing:$number", observedAt = instant(2)).copy(
                    sourceType = type,
                    closingSessionNumber = if (number == 402) 0 else number,
                )
            }
        val broken = batch(*items.toTypedArray()).copy(sourceType = type)
        org.junit.jupiter.api.assertThrows<NoSuchElementException> {
            adapter.commitClosingScan(later, broken, instant(2))
        }
        assertThat(adapter.sourceFreshness().single { it.sourceType == type }.lastSuccessfulAt).isEqualTo(instant(1))
        assertThat(jdbcTemplate.queryForObject("select count(*) from admin_operation_cases", Int::class.java)).isZero()
        assertThat(jdbcTemplate.queryForObject("select count(*) from admin_operation_case_events", Int::class.java)).isZero()
    }

    @Test
    fun `late closing scan cannot undo a mixed bulk reopen or its history`() {
        val type = AdminOperationSourceType.CLOSING_RISK

        fun commit(
            hour: Int,
            numbers: List<Int>,
        ) {
            val time = instant(hour)
            val signals =
                numbers.mapIndexed { index, number ->
                    signal("closing:$index", observedAt = time).copy(sourceType = type, closingSessionNumber = number)
                }
            val scan = batch(*signals.toTypedArray(), generatedAt = time).copy(sourceType = type)
            val freshness = AdminOperationSourceFreshness(type, AdminOperationSourceStatus.AVAILABLE, time, time, true)
            adapter.commitClosingScan(freshness, scan, time)
        }
        commit(1, listOf(1, 2, 3))
        commit(2, emptyList())
        commit(4, listOf(1, 9, 3, 4))
        commit(3, emptyList())
        assertThat(adapter.sourceFreshness().single { it.sourceType == type }.lastSuccessfulAt).isEqualTo(instant(4))
        val rows =
            jdbcTemplate.queryForList(
                """
                select concat(closing_session_number, '-', state, '-', reopen_count, '-', version)
                from admin_operation_cases order by source_key
                """.trimIndent(),
                String::class.java,
            )
        assertThat(rows).containsExactly("1-OPEN-1-2", "9-OPEN-1-2", "3-OPEN-1-2", "4-OPEN-0-0")
        assertThat(jdbcTemplate.queryForObject("select count(*) from admin_operation_case_events", Int::class.java)).isEqualTo(10)
    }

    @Test
    fun `the closing number survives a time only refresh and converges on ties`() {
        val type = AdminOperationSourceType.CLOSING_RISK
        val club = UUID.fromString("00000000-0000-0000-0000-000000000001")

        fun refresh(
            number: Int?,
            time: Int,
        ): Int? {
            val item = signal(observedAt = instant(time)).copy(sourceType = type, clubId = club, closingSessionNumber = number)
            val updated = adapter.reconcile(batch(item).copy(sourceType = type), instant(time)).single()
            return adapter.get(updated.id)?.closingSessionNumber
        }
        assertThat(refresh(null, 1)).isNull()
        assertThat(refresh(41, 2)).isEqualTo(41)
        assertThat(refresh(41, 3)).isEqualTo(41)
        assertThat(refresh(42, 3)).isEqualTo(42)
        assertThat(refresh(41, 3)).isEqualTo(42)
        assertThat(refresh(43, 2)).isEqualTo(42)
        assertThat(refresh(40, 4)).isEqualTo(40)
    }

    @Test
    fun `an older scan cannot reopen or create a closing case after a newer exclusion`() {
        val type = AdminOperationSourceType.CLOSING_RISK
        val first = signal(observedAt = instant(4)).copy(sourceType = type)
        val opened = adapter.reconcile(batch(first).copy(sourceType = type), instant(4)).single()
        val missing = batch(generatedAt = instant(6)).copy(sourceType = type, clearedSourceKeys = emptySet())
        adapter.reconcile(missing, instant(6))
        val late = first.copy(observedAt = instant(5))
        adapter.reconcile(batch(late).copy(sourceType = type), instant(7))
        assertThat(adapter.get(opened.id)?.outOfScope).isTrue()
        adapter.recordSourceFreshness(
            AdminOperationSourceFreshness(type, AdminOperationSourceStatus.AVAILABLE, instant(6), instant(6), true),
        )
        val stale = batch(late, late.copy(sourceKey = "old")).copy(sourceType = type)
        assertThat(adapter.reconcile(stale, instant(7))).isEmpty()
        assertThat(adapter.history(opened.id, 10)).hasSize(2)
        val fresh = first.copy(observedAt = instant(8))
        adapter.reconcile(batch(fresh).copy(sourceType = type), instant(8))
        val current = adapter.get(opened.id)
        assertThat(current?.state).isEqualTo(AdminOperationCaseState.OPEN)
        assertThat(current?.outOfScope).isFalse()
        assertThat(current?.reopenCount).isEqualTo(1)
    }

    @Test
    fun `equal-time authoritative omission does not resolve an active observation`() {
        val observedAt = instant(hour = 5)
        val opened = adapter.reconcile(batch(signal(observedAt = observedAt)), observedAt).single()

        adapter.reconcile(
            batch(generatedAt = observedAt, authoritative = true),
            observedAt.plusHours(1),
        )

        assertThat(adapter.get(opened.id)?.state).isEqualTo(AdminOperationCaseState.OPEN)
        assertThat(adapter.get(opened.id)?.lastObservedAt).isEqualTo(observedAt)
        assertThat(adapter.history(opened.id, 10).map { it.reasonCode }).containsExactly("SIGNAL_OPENED")
    }

    @Test
    fun `equal-time freshness conflicts converge conservatively in both arrival orders`() {
        val attemptedAt = instant(hour = 8)
        val earlierSuccess = attemptedAt.minusHours(1)
        val laterSuccess = attemptedAt

        recordEqualFreshnessConflict(
            sourceType = AdminOperationSourceType.NOTIFICATION,
            attemptedAt = attemptedAt,
            earlierSuccess = earlierSuccess,
            laterSuccess = laterSuccess,
            unavailableFirst = false,
        )
        recordEqualFreshnessConflict(
            sourceType = AdminOperationSourceType.AI_JOB,
            attemptedAt = attemptedAt,
            earlierSuccess = earlierSuccess,
            laterSuccess = laterSuccess,
            unavailableFirst = true,
        )

        val freshness = adapter.sourceFreshness().associateBy { it.sourceType }
        listOf(AdminOperationSourceType.NOTIFICATION, AdminOperationSourceType.AI_JOB).forEach { sourceType ->
            assertThat(freshness.getValue(sourceType).status).isEqualTo(AdminOperationSourceStatus.UNAVAILABLE)
            assertThat(freshness.getValue(sourceType).generatedAt).isEqualTo(attemptedAt)
            assertThat(freshness.getValue(sourceType).lastSuccessfulAt).isEqualTo(laterSuccess)
            assertThat(freshness.getValue(sourceType).authoritative).isFalse()
        }
    }

    @Test
    fun `equal-time case projections converge by stable comparator in both arrival orders`() {
        val observedAt = instant(hour = 10)
        assertEqualObservationOrdersConverge(
            prefix = "severity",
            preferred =
                signal(
                    severity = AdminOperationSeverity.CRITICAL,
                    impactCount = 1,
                    summaryCode = "Z_SUMMARY",
                    detailHref = "/admin/notifications/z",
                    observedAt = observedAt,
                ),
            other =
                signal(
                    severity = AdminOperationSeverity.WARNING,
                    impactCount = 99,
                    summaryCode = "A_SUMMARY",
                    detailHref = "/admin/notifications/a",
                    observedAt = observedAt,
                ),
        )
        assertEqualObservationOrdersConverge(
            prefix = "impact",
            preferred =
                signal(
                    severity = AdminOperationSeverity.WARNING,
                    impactCount = 10,
                    summaryCode = "Z_SUMMARY",
                    detailHref = "/admin/notifications/z",
                    observedAt = observedAt,
                ),
            other =
                signal(
                    severity = AdminOperationSeverity.WARNING,
                    impactCount = 2,
                    summaryCode = "A_SUMMARY",
                    detailHref = "/admin/notifications/a",
                    observedAt = observedAt,
                ),
        )
        assertEqualObservationOrdersConverge(
            prefix = "stable",
            preferred =
                signal(
                    severity = AdminOperationSeverity.WARNING,
                    impactCount = 5,
                    summaryCode = "SAME_SUMMARY",
                    detailHref = "/admin/notifications/a",
                    observedAt = observedAt,
                ),
            other =
                signal(
                    severity = AdminOperationSeverity.WARNING,
                    impactCount = 5,
                    summaryCode = "SAME_SUMMARY",
                    detailHref = "/admin/notifications/z",
                    observedAt = observedAt,
                ),
        )
    }

    @Test
    fun `equal-time observation does not reopen a resolved case or append an event`() {
        seedActor()
        val observedAt = instant(hour = 10)
        val opened = adapter.reconcile(batch(signal(observedAt = observedAt)), observedAt).single()
        val resolved =
            adapter.transition(
                AdminOperationTransitionCommand(
                    caseId = opened.id,
                    expectedVersion = opened.version,
                    action = AdminOperationAction.RESOLVE,
                    actorAdminId = UUID.fromString(EQUAL_TIME_ACTOR_ID),
                    snoozedUntil = null,
                    reasonCode = "OPERATOR_RESOLVED",
                    now = observedAt.plusMinutes(1),
                ),
            ) as AdminOperationCaseUpdateResult.Updated

        adapter.reconcile(
            batch(
                signal(
                    severity = AdminOperationSeverity.CRITICAL,
                    impactCount = 9,
                    observedAt = observedAt,
                ),
                generatedAt = observedAt,
            ),
            observedAt.plusMinutes(2),
        )

        val persisted = requireNotNull(adapter.get(opened.id))
        assertThat(persisted.state).isEqualTo(AdminOperationCaseState.RESOLVED)
        assertThat(persisted.reopenCount).isZero()
        assertThat(persisted.version).isEqualTo(resolved.case.version)
        assertThat(
            jdbcTemplate.queryForObject(
                "select resolution_code from admin_operation_cases where id = ?",
                String::class.java,
                opened.id.toString(),
            ),
        ).isEqualTo("OPERATOR_RESOLVED")
        assertThat(adapter.history(opened.id, 10).map { it.reasonCode })
            .containsExactly("OPERATOR_RESOLVED", "SIGNAL_OPENED")
    }

    private fun recordEqualFreshnessConflict(
        sourceType: AdminOperationSourceType,
        attemptedAt: OffsetDateTime,
        earlierSuccess: OffsetDateTime,
        laterSuccess: OffsetDateTime,
        unavailableFirst: Boolean,
    ) {
        val available =
            AdminOperationSourceFreshness(
                sourceType = sourceType,
                status = AdminOperationSourceStatus.AVAILABLE,
                generatedAt = attemptedAt,
                lastSuccessfulAt = laterSuccess,
                authoritative = true,
            )
        val unavailable =
            AdminOperationSourceFreshness(
                sourceType = sourceType,
                status = AdminOperationSourceStatus.UNAVAILABLE,
                generatedAt = attemptedAt,
                lastSuccessfulAt = earlierSuccess,
                authoritative = false,
            )
        if (unavailableFirst) {
            adapter.recordSourceFreshness(unavailable)
            adapter.recordSourceFreshness(available)
        } else {
            adapter.recordSourceFreshness(available)
            adapter.recordSourceFreshness(unavailable)
        }
    }

    private fun assertEqualObservationOrdersConverge(
        prefix: String,
        preferred: AdminOperationSignal,
        other: AdminOperationSignal,
    ) {
        listOf(
            "preferred-first" to listOf(preferred, other),
            "preferred-last" to listOf(other, preferred),
        ).forEach { (suffix, orderedSignals) ->
            val sourceKey = "$prefix-$suffix"
            orderedSignals.forEach { projection ->
                adapter.reconcile(
                    batch(projection.copy(sourceKey = sourceKey), generatedAt = projection.observedAt),
                    projection.observedAt,
                )
            }
            val persisted =
                adapter
                    .list(
                        AdminOperationCaseFilter(),
                        PageRequest(20, emptyMap()),
                        UUID.fromString(EQUAL_TIME_ACTOR_ID),
                    ).items
                    .single { it.sourceKey == sourceKey }
            assertThat(persisted.severity).isEqualTo(preferred.severity)
            assertThat(persisted.impactCount).isEqualTo(preferred.impactCount)
            assertThat(persisted.summaryCode).isEqualTo(preferred.summaryCode)
            assertThat(persisted.detailHref).isEqualTo(preferred.detailHref)
            assertThat(persisted.version).isZero()
            assertThat(adapter.history(persisted.id, 10).map { it.reasonCode }).containsExactly("SIGNAL_OPENED")
        }
    }

    private fun seedActor() {
        jdbcTemplate.update(
            """
            insert into users (id, email, name, short_name, auth_provider)
            values (?, 'equal-time-admin@example.invalid', 'Operation Actor', 'Actor', 'GOOGLE')
            """.trimIndent(),
            EQUAL_TIME_ACTOR_ID,
        )
    }

    private fun batch(
        vararg signals: AdminOperationSignal,
        status: AdminOperationSourceStatus = AdminOperationSourceStatus.AVAILABLE,
        generatedAt: OffsetDateTime = signals.maxOfOrNull { it.observedAt } ?: instant(),
        authoritative: Boolean = true,
    ) = AdminOperationSignalBatch(
        sourceType = AdminOperationSourceType.NOTIFICATION,
        status = status,
        generatedAt = generatedAt,
        authoritative = authoritative,
        signals = signals.toList(),
    )

    private fun signal(
        sourceKey: String = "delivery-backlog:test",
        severity: AdminOperationSeverity = AdminOperationSeverity.WARNING,
        impactCount: Int = 2,
        summaryCode: String = "NOTIFICATION_DELIVERY_BACKLOG",
        detailHref: String = "/admin/notifications",
        observedAt: OffsetDateTime = instant(),
    ) = AdminOperationSignal(
        sourceType = AdminOperationSourceType.NOTIFICATION,
        sourceKey = sourceKey,
        clubId = null,
        severity = severity,
        summaryCode = summaryCode,
        impactCount = impactCount,
        detailHref = detailHref,
        observedAt = observedAt,
    )

    private fun instant(hour: Int = 0): OffsetDateTime = OffsetDateTime.of(2026, 8, 4, hour, 0, 0, 0, ZoneOffset.UTC)
}
