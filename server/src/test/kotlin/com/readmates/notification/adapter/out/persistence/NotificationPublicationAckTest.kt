package com.readmates.notification.adapter.out.persistence

import com.readmates.notification.application.config.NotificationRuntimeProperties
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.mockito.ArgumentMatchers.anyString
import org.mockito.ArgumentMatchers.eq
import org.mockito.Mockito
import org.springframework.dao.CannotAcquireLockException
import org.springframework.jdbc.core.JdbcTemplate
import tools.jackson.databind.json.JsonMapper
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID

class NotificationPublicationAckTest {
    private val jdbc = Mockito.mock(JdbcTemplate::class.java)
    private val adapter = JdbcNotificationEventOutboxAdapter(jdbc, JsonMapper.builder().build(), "test", NotificationRuntimeProperties())
    private val id = UUID.randomUUID()
    private val lease = OffsetDateTime.now(ZoneOffset.UTC)

    @Test
    fun `a transient lock failure retries the original lease and respects lost ownership`() {
        Mockito
            .`when`(jdbc.update(anyString(), eq(id.toString()), eq(lease.toLocalDateTime())))
            .thenThrow(CannotAcquireLockException("concurrent worker"))
            .thenReturn(0)

        assertThat(adapter.markPublished(id, lease)).isFalse()
        Mockito.verify(jdbc, Mockito.times(2)).update(anyString(), eq(id.toString()), eq(lease.toLocalDateTime()))
    }

    @Test
    fun `a persistent lock failure stops after one retry`() {
        Mockito
            .`when`(jdbc.update(anyString(), eq(id.toString()), eq(lease.toLocalDateTime())))
            .thenThrow(CannotAcquireLockException("concurrent worker"))

        assertThatThrownBy { adapter.markPublished(id, lease) }.isInstanceOf(CannotAcquireLockException::class.java)
        Mockito.verify(jdbc, Mockito.times(2)).update(anyString(), eq(id.toString()), eq(lease.toLocalDateTime()))
    }
}
