package com.readmates.aigen.adapter.out.llm.springai

import com.readmates.aigen.config.GoogleGenAiSpringAiModelFactory
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable
import java.time.Duration

/**
 * Opt-in paid contract for the preview model's no-thinking structured-output behavior.
 * Normal CI never sends this request: key, paid-tier confirmation, and an explicit live flag are all required.
 */
@EnabledIfEnvironmentVariable(named = "READMATES_AIGEN_LIVE_CONTRACT", matches = "true")
class GoogleGenAiSpringAiLiveContractTest {
    @Test
    fun `preview model accepts zero thinking and strict JSON output`() {
        val apiKey =
            previewProbeApiKey(
                System.getenv(RETENTION_CONFIRMATION),
                System.getenv(GoogleGenAiSpringAiModelFactory.API_KEY_ENV),
            )
        val model =
            GoogleGenAiSpringAiModelFactory
                .create(apiKey = apiKey, timeout = Duration.ofMinutes(4))
                .model

        verifyPreviewProbe(model)
    }
}

private const val RETENTION_CONFIRMATION = "READMATES_AIGEN_GOOGLE_PAID_TIER_RETENTION_CONFIRMED"

internal fun previewProbeApiKey(
    confirmation: String?,
    key: String?,
): String {
    require(confirmation == "true") { "Explicit live probe requires $RETENTION_CONFIRMATION=true" }
    return requireNotNull(key?.takeIf { it.isNotBlank() }) { "Missing ${GoogleGenAiSpringAiModelFactory.API_KEY_ENV}" }
}
