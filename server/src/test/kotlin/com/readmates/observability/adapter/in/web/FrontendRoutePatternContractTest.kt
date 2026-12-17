@file:Suppress("ktlint:standard:package-name")

package com.readmates.observability.adapter.`in`.web

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.nio.file.Files
import java.nio.file.Path

class FrontendRoutePatternContractTest {
    @Test
    fun `server accepts exactly the patterns the browser can report`() {
        val source =
            listOf(Path.of("."), Path.of(".."))
                .map { it.resolve("front/shared/observability/route-patterns.ts") }
                .first(Files::exists)
        val browserPatterns =
            Regex("""pattern: "([^"]+)"""")
                .findAll(Files.readString(source))
                .map { it.groupValues[1] }
                .toSet()

        assertThat(browserPatterns).hasSizeGreaterThan(60)
        assertThat(frontendRoutePatterns).isEqualTo(browserPatterns + "unknown")
    }
}
