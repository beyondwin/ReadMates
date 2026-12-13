package com.readmates.admin.analytics.adapter.out.persistence

import com.readmates.admin.analytics.application.model.AnalyticsWindow
import com.readmates.support.ReadmatesMySqlIntegrationTestSupport
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Clock

@SpringBootTest(properties = ["spring.flyway.locations=classpath:db/mysql/migration,classpath:db/mysql/dev"])
@Tag("integration")
class JdbcAdminAnalyticsAdapterTest(
    @param:Autowired private val jdbcTemplate: JdbcTemplate,
) : ReadmatesMySqlIntegrationTestSupport() {
    private val adapter = JdbcAdminAnalyticsAdapter(jdbcTemplate, Clock.systemUTC())

    @Test
    @org.springframework.transaction.annotation.Transactional
    fun `counts attendance once per meeting excluding removed members and unanswered invitations`() {
        jdbcTemplate.update("update sessions set session_date = utc_date() where state = 'PUBLISHED'")
        jdbcTemplate.update("update session_participants set attendance_status = 'ABSENT'")
        jdbcTemplate.update(
            """
            update session_participants p
            join sessions s on p.session_id = s.id and p.club_id = s.club_id
            set p.attendance_status = 'ATTENDED',
                p.participation_status = if(s.number = 1, 'REMOVED', 'ACTIVE')
            where s.state = 'PUBLISHED' and s.number in (1,2,3)
              and p.membership_id = (select id from memberships where club_id=s.club_id and role='HOST' limit 1)
            """.trimIndent(),
        )
        val series = adapter.loadAggregates(AnalyticsWindow.LAST_7D).series
        assertThat(series).hasSize(7)
        assertThat(series.sumOf { it.attendance }).isEqualTo(2)
        assertThat(series.last().attendance).isEqualTo(2)
    }

    @Test
    fun `loads internally consistent aggregates against dev seed`() {
        val raw = adapter.loadAggregates(AnalyticsWindow.LAST_90D)

        assertThat(raw.sessionsCurrent).isGreaterThanOrEqualTo(0)
        assertThat(raw.completedSessionsCurrent).isLessThanOrEqualTo(raw.sessionsCurrent)
        assertThat(raw.goingMaybeCurrent).isLessThanOrEqualTo(raw.participantsCurrent)
        assertThat(raw.notifSentCurrent).isLessThanOrEqualTo(raw.notifTerminalCurrent)
        raw.benchmark.forEach { assertThat(it.slug).isNotBlank() }

        val monthlyRaw = adapter.loadAggregates(AnalyticsWindow.LAST_30D)
        assertThat(monthlyRaw.series).isNotEmpty
        assertThat(monthlyRaw.series).hasSizeLessThanOrEqualTo(5)
    }
}
