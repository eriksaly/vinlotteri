package no.isys.wineforall.controller

import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.bind.annotation.RestControllerAdvice

/**
 * Turns the services' `require(...)` and `error(...)` failures into a 400 with their (Norwegian) message,
 * which the frontend shows as `response.data.message`. Without this, Spring answers 500 and leaves the
 * message out, so the pages could only show a generic fallback.
 */
@RestControllerAdvice(basePackages = ["no.isys.wineforall.controller"])
class ApiExceptionHandler {

    @ExceptionHandler(IllegalArgumentException::class, IllegalStateException::class)
    fun handleRejected(e: RuntimeException): ResponseEntity<Map<String, String?>> =
        ResponseEntity.status(HttpStatus.BAD_REQUEST).body(mapOf("message" to e.message))
}
