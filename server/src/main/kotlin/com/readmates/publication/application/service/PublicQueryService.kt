package com.readmates.publication.application.service

import com.readmates.club.application.port.`in`.ResolveClubContextUseCase
import com.readmates.publication.application.model.PublicClubResult
import com.readmates.publication.application.model.PublicSessionDetailResult
import com.readmates.publication.application.port.`in`.GetPublicClubUseCase
import com.readmates.publication.application.port.`in`.GetPublicSessionUseCase
import com.readmates.publication.application.port.out.LoadPublishedPublicDataPort
import com.readmates.publication.application.port.out.PublicReadCachePort
import com.readmates.shared.architecture.ReadOnlyApplicationService
import org.springframework.stereotype.Service
import java.util.UUID

@ReadOnlyApplicationService
@Service
class PublicQueryService(
    private val loadPublishedPublicDataPort: LoadPublishedPublicDataPort,
    private val cache: PublicReadCachePort = PublicReadCachePort.Noop(),
    private val resolveClubContextUseCase: ResolveClubContextUseCase? = null,
) : GetPublicClubUseCase,
    GetPublicSessionUseCase {
    override fun getClub(clubSlug: String): PublicClubResult? {
        val clubId = resolveClubId(clubSlug)
        if (clubId != null) {
            cache.getClub(clubId)?.let { return it.takeIf { loadPublishedPublicDataPort.allowsCachedRead(clubSlug) } }
            return loadPublishedPublicDataPort.loadClub(clubSlug)?.also {
                cache.putClub(clubId, it)
            }
        }

        cache.getClub(clubSlug)?.let { return it.takeIf { loadPublishedPublicDataPort.allowsCachedRead(clubSlug) } }
        return loadPublishedPublicDataPort.loadClub(clubSlug)?.also {
            cache.putClub(clubSlug, it)
        }
    }

    override fun getSession(
        clubSlug: String,
        sessionId: UUID,
    ): PublicSessionDetailResult? {
        val clubId = resolveClubId(clubSlug)
        if (clubId != null) {
            cache.getSession(clubId, sessionId)?.let { return it.takeIf { loadPublishedPublicDataPort.allowsCachedRead(clubSlug) } }
            return loadPublishedPublicDataPort.loadSession(clubSlug, sessionId)?.also {
                cache.putSession(clubId, sessionId, it)
            }
        }

        cache.getSession(clubSlug, sessionId)?.let { return it.takeIf { loadPublishedPublicDataPort.allowsCachedRead(clubSlug) } }
        return loadPublishedPublicDataPort.loadSession(clubSlug, sessionId)?.also {
            cache.putSession(clubSlug, sessionId, it)
        }
    }

    private fun resolveClubId(clubSlug: String): UUID? =
        cache.getClubId(clubSlug)
            ?: resolveClubContextUseCase?.resolveBySlug(clubSlug)?.clubId?.also {
                cache.putClubId(clubSlug, it)
            }
}
