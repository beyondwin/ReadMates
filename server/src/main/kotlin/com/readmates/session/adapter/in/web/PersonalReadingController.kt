@file:Suppress("ktlint:standard:package-name")

package com.readmates.session.adapter.`in`.web

import com.readmates.session.application.model.InvalidPassage
import com.readmates.session.application.model.PassageConflict
import com.readmates.session.application.model.PassageInput
import com.readmates.session.application.port.`in`.PersonalReadingUseCase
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
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/api/me/reading")
class PersonalReadingController(
    private val reading: PersonalReadingUseCase,
) {
    @GetMapping
    fun books(member: CurrentMember) = ResponseEntity.ok().header("Cache-Control", "private, no-store").body(reading.books(member))

    @PostMapping("/passages")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun add(
        member: CurrentMember,
        @RequestBody input: PassageInput,
    ) = reading.save(member, null, input)

    @PutMapping("/passages/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun edit(
        member: CurrentMember,
        @PathVariable id: UUID,
        @RequestBody input: PassageInput,
    ) = reading.save(member, id, input)

    @DeleteMapping("/passages/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun remove(
        member: CurrentMember,
        @PathVariable id: UUID,
        @RequestParam revision: Int,
    ) = reading.remove(member, id, revision)

    @ExceptionHandler(PassageConflict::class)
    @ResponseStatus(HttpStatus.CONFLICT)
    fun conflict() = Unit

    @ExceptionHandler(InvalidPassage::class)
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    fun invalid() = Unit
}
