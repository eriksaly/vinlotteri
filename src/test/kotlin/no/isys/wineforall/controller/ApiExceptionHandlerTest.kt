package no.isys.wineforall.controller

import no.isys.wineforall.config.SecurityConfig
import no.isys.wineforall.repository.AppUserRepository
import no.isys.wineforall.service.AppUserService
import no.isys.wineforall.service.DrawingService
import no.isys.wineforall.service.InventoryService
import no.isys.wineforall.service.LotteryService
import no.isys.wineforall.service.PrizeService
import no.isys.wineforall.service.VinmonopoletService
import no.isys.wineforall.service.WineReviewSyncJob
import org.junit.jupiter.api.Test
import org.mockito.Mockito.`when`
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest
import org.springframework.context.annotation.Import
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

@WebMvcTest(controllers = [AdminController::class])
@Import(SecurityConfig::class)
class ApiExceptionHandlerTest {

    @Autowired
    lateinit var mockMvc: MockMvc

    @MockitoBean lateinit var lotteryService: LotteryService
    @MockitoBean lateinit var drawingService: DrawingService
    @MockitoBean lateinit var vinmonopoletService: VinmonopoletService
    @MockitoBean lateinit var inventoryService: InventoryService
    @MockitoBean lateinit var prizeService: PrizeService
    @MockitoBean lateinit var wineReviewSyncJob: WineReviewSyncJob
    @MockitoBean lateinit var appUserRepository: AppUserRepository
    @MockitoBean lateinit var appUserService: AppUserService

    @Test
    fun `a failed require is a 400 with its message`() {
        `when`(lotteryService.getReplay(7)).thenThrow(IllegalArgumentException("Bare avsluttede lotterier kan spilles av"))

        mockMvc.perform(get("/api/admin/lottery/7/replay").with(user("admin").roles("ADMIN")))
            .andExpect(status().isBadRequest)
            .andExpect(jsonPath("$.message").value("Bare avsluttede lotterier kan spilles av"))
    }

    @Test
    fun `a failed error() is a 400 with its message`() {
        `when`(drawingService.drawNextWinner()).thenThrow(IllegalStateException("Ingen trekning pågår"))

        mockMvc.perform(post("/api/admin/lottery/draw").with(user("admin").roles("ADMIN")).with(csrf()))
            .andExpect(status().isBadRequest)
            .andExpect(jsonPath("$.message").value("Ingen trekning pågår"))
    }
}
