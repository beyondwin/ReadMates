package com.readmates.club.application.model

import java.time.LocalDate
import java.time.OffsetDateTime
import java.util.UUID

data class AdminClubOperationsSnapshot(
    val schema: String = "admin.club_operations_snapshot.v1",
    val generatedAt: OffsetDateTime,
    val club: AdminClubOperationsClub,
    val readiness: AdminClubReadinessSummary,
    val memberActivity: AdminClubMemberActivity,
    val sessionProgress: AdminClubSessionProgress,
    val notificationHealth: AdminClubNotificationHealth,
    val aiUsage: AdminClubAiUsage,
    val closingRisks: AdminClubClosingRisks = AdminClubClosingRisks(0, 0, 0, emptyList()),
    val safeLinks: List<AdminClubSafeLink>,
)

data class AdminClubOperationsClub(
    val clubId: UUID,
    val slug: String,
    val name: String,
    val status: String,
    val publicVisibility: String,
)

data class AdminClubReadinessSummary(
    val state: String,
    val blockingReasons: List<String>,
    val nextAction: String?,
)

data class AdminClubMemberActivity(
    val activeCount: Int,
    val dormantCount: Int,
    val pendingViewerCount: Int,
    val hostCount: Int,
)

data class AdminClubSessionProgress(
    val upcomingCount: Int,
    val currentOpenCount: Int,
    val closedCount: Int,
    val publishedRecordCount: Int,
    val incompleteRecordCount: Int,
)

data class AdminClubClosingRisks(
    val incompleteCount: Int,
    val blockedCount: Int,
    val readyCount: Int,
    val items: List<AdminClubClosingRiskItem>,
    val recentlyResolvedItems: List<AdminClubClosingRiskItem> = emptyList(),
    val trackingUnavailable: Boolean = false,
)

data class AdminClosingNotificationIssue(
    val reason: String,
    val eventId: UUID?,
    val nextAttemptAt: OffsetDateTime?,
    val overdueEmails: Int,
    val oldestOverdueMinutes: Long?,
    val stoppedEmails: Int,
    val unknownEmails: Int,
)

data class AdminClubClosingRiskItem(
    val sessionId: UUID,
    val sessionNumber: Int,
    val bookTitle: String,
    val meetingDate: LocalDate,
    val overallState: String,
    val primaryBlocker: String?,
    val hostClosingHref: String,
    val notificationIssue: AdminClosingNotificationIssue? = null,
    val firstDetectedAt: OffsetDateTime? = null,
    val lastSeenAt: OffsetDateTime? = null,
    val resolvedAt: OffsetDateTime? = null,
    val ageDays: Long? = null,
    val occurrenceCount: Int = 0,
    val ledgerState: String = "UNTRACKED",
)

data class AdminTodayClosingRiskSnapshot(
    val schema: String = "admin.today_closing_risks.v1",
    val generatedAt: OffsetDateTime,
    val items: List<AdminTodayClosingRiskItem>,
    val clearedSessionIds: Set<UUID> = emptySet(),
    val trackingUnavailable: Boolean = false,
)

data class AdminTodayClosingRiskItem(
    val clubId: UUID,
    val clubSlug: String,
    val clubName: String,
    val sessionId: UUID,
    val sessionNumber: Int,
    val bookTitle: String,
    val meetingDate: LocalDate,
    val overallState: String,
    val primaryBlocker: String?,
    val hostClosingHref: String,
    val notificationIssue: AdminClosingNotificationIssue? = null,
    val firstDetectedAt: OffsetDateTime? = null,
    val lastSeenAt: OffsetDateTime? = null,
    val resolvedAt: OffsetDateTime? = null,
    val ageDays: Long? = null,
    val occurrenceCount: Int = 0,
    val ledgerState: String = "UNTRACKED",
)

data class AdminClubNotificationHealth(
    val pending: Int,
    val failed: Int,
    val dead: Int,
    val lastSuccessAt: OffsetDateTime?,
    val failureClusters: List<AdminClubNotificationFailureCluster>,
    val recentFailed7d: Int = 0,
    val priorFailed7d: Int = 0,
    val recordFailures: List<AdminRecordMailFailure> = emptyList(),
)

data class AdminRecordMailFailure(
    val eventId: UUID,
    val sessionNumber: Int,
    val eventType: String,
    val failedEmails: Int,
)

data class AdminClubNotificationFailureCluster(
    val safeErrorCode: String,
    val count: Int,
)

data class AdminClubAiUsage(
    val activeJobs: Int,
    val failedRecentJobs: Int,
    val staleCandidates: Int,
    val costEstimateUsd: String,
    val state: String,
    val priorFailedJobs7d: Int = 0,
)

data class AdminClubSafeLink(
    val label: String,
    val href: String,
    val kind: String,
)
