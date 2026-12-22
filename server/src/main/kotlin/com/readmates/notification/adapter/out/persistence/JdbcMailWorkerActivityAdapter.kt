package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.model.AdminMailWorkerActivity
import com.readmates.notification.application.port.out.MailWorkerActivityPort
import com.readmates.shared.db.utcOffsetDateTime
import com.readmates.shared.db.utcOffsetDateTimeOrNull
import org.slf4j.LoggerFactory
import org.springframework.dao.DataAccessException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.stereotype.Repository
import java.time.Duration
import java.time.OffsetDateTime

@Repository
class JdbcMailWorkerActivityAdapter(
    private val jdbcTemplate: JdbcTemplate,
) : MailWorkerActivityPort {
    private val logger = LoggerFactory.getLogger(javaClass)

    private fun record(
        sql: String,
        vararg args: Any,
    ) {
        try {
            jdbcTemplate.update(sql, *args)
        } catch (failure: DataAccessException) {
            logger.warn("Mail worker activity unavailable type={}", failure.javaClass.simpleName)
        }
    }

    override fun started() {
        record("update notification_worker_activity set started_at = utc_timestamp(6) where worker_name = 'email'")
    }

    override fun completed(processed: Int) {
        record(
            "update notification_worker_activity set completed_at = utc_timestamp(6), processed_count = ? where worker_name = 'email'",
            processed,
        )
    }

    override fun failed() {
        record("update notification_worker_activity set failed_at = utc_timestamp(6) where worker_name = 'email'")
    }
}

private const val MISSED_INTERVALS = 3L

internal fun JdbcTemplate.mailWorkerObservation(interval: Duration): Pair<OffsetDateTime, AdminMailWorkerActivity> =
    query(
        """
        select observed_at, started_at, completed_at, failed_at, processed_count
        from (select utc_timestamp(6) as observed_at) observation
        left join notification_worker_activity on worker_name = 'email'
        """.trimIndent(),
        { rs, _ ->
            val now = rs.utcOffsetDateTime("observed_at")
            val started = rs.utcOffsetDateTimeOrNull("started_at")
            val completed = rs.utcOffsetDateTimeOrNull("completed_at")
            val failed = rs.utcOffsetDateTimeOrNull("failed_at")
            val last = listOfNotNull(started, completed, failed).maxOrNull()
            val threshold = maxOf(Duration.ofMinutes(2), interval.multipliedBy(MISSED_INTERVALS))
            val state =
                when {
                    last == null -> "UNOBSERVED"
                    Duration.between(last, now) >= threshold -> "STALE"
                    last == failed -> "FAILED"
                    last == completed -> "COMPLETED"
                    else -> "STARTED"
                }
            now to AdminMailWorkerActivity(state, started, completed, failed, rs.getObject("processed_count") as Int?)
        },
    ).single()
