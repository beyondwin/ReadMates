@file:Suppress("ktlint:standard:package-name")

package com.readmates.session.adapter.`in`.web

import com.readmates.session.application.model.BookChoice
import com.readmates.session.application.model.BookPoll
import com.readmates.session.application.model.BookPollConflict
import com.readmates.session.application.model.CreateBookPoll
import com.readmates.session.application.model.InvalidBookPoll
import com.readmates.session.application.port.`in`.BookPollUseCase
import com.readmates.shared.adapter.`in`.web.apiErrorResponse
import com.readmates.shared.security.CurrentMember
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

data class BookPollResponse(
    val poll: BookPoll?,
)

data class BookSelection(
    val position: Int,
    val reason: String? = null,
)

@RestController
class BookPollController(
    private val polls: BookPollUseCase,
) {
    @GetMapping("/api/book-polls/current")
    fun current(member: CurrentMember) = response(polls.current(member))

    @PostMapping("/api/host/book-polls")
    fun create(
        member: CurrentMember,
        @RequestBody input: CreateBookPoll,
    ) = response(polls.create(member, input))

    @PostMapping("/api/book-polls/{id}/candidates")
    fun suggest(
        member: CurrentMember,
        @PathVariable id: UUID,
        @RequestBody book: BookChoice,
    ) = response(polls.suggest(member, id, book))

    @PutMapping("/api/book-polls/{id}/my-vote")
    fun vote(
        member: CurrentMember,
        @PathVariable id: UUID,
        @RequestBody choice: BookSelection,
    ) = response(polls.vote(member, id, choice.position))

    @DeleteMapping("/api/book-polls/{id}/my-vote")
    fun cancel(
        member: CurrentMember,
        @PathVariable id: UUID,
    ) = response(polls.vote(member, id, null))

    @PostMapping("/api/host/book-polls/{id}/close")
    fun close(
        member: CurrentMember,
        @PathVariable id: UUID,
    ) = response(polls.close(member, id))

    @PostMapping("/api/host/book-polls/{id}/select")
    fun select(
        member: CurrentMember,
        @PathVariable id: UUID,
        @RequestBody choice: BookSelection,
    ) = response(polls.select(member, id, choice.position, choice.reason))

    private fun response(poll: BookPoll?) = ResponseEntity.ok().header("Cache-Control", "private, no-store").body(BookPollResponse(poll))

    @ExceptionHandler(BookPollConflict::class)
    fun conflict() = apiErrorResponse(HttpStatus.CONFLICT, "BOOK_POLL_CHANGED", "투표가 바뀌었어요. 최신 결과를 확인해 주세요.")

    @ExceptionHandler(InvalidBookPoll::class)
    fun invalid() = apiErrorResponse(HttpStatus.BAD_REQUEST, "INVALID_BOOK_POLL", "선택한 책과 입력한 내용을 확인해 주세요.")
}
