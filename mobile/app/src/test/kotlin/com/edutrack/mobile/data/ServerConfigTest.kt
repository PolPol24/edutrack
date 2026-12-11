package com.edutrack.mobile.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ServerConfigTest {

    @Test
    fun verifySecretKey_acceptsExactStaticKey() {
        assertTrue(PrivateAccessConfig.verifySecretKey("EduTrack2026_BSCS-3D"))
    }

    @Test
    fun verifySecretKey_rejectsWrongCaseWhitespaceOrInvalidKeys() {
        assertFalse(PrivateAccessConfig.verifySecretKey(""))
        assertFalse(PrivateAccessConfig.verifySecretKey("edutrack2026_bscs-3d"))
        assertFalse(PrivateAccessConfig.verifySecretKey("EduTrack2026_BSCS-3D "))
        assertFalse(PrivateAccessConfig.verifySecretKey(" EduTrack2026_BSCS-3D"))
        assertFalse(PrivateAccessConfig.verifySecretKey("EduTrack2026_BSCS-3C"))
        assertFalse(PrivateAccessConfig.verifySecretKey("wrong-key"))
    }

    @Test
    fun urlValidator_normalizesValidHttpAndHttpsUrls() {
        assertEquals(
            UrlValidationResult.Valid("https://192.168.1.61:3001/"),
            EduTrackUrlValidator.validateAndNormalize("https://192.168.1.61:3001")
        )
        assertEquals(
            UrlValidationResult.Valid("http://192.168.1.50:3001/register"),
            EduTrackUrlValidator.validateAndNormalize("  http://192.168.1.50:3001/register  ")
        )
        assertEquals(
            UrlValidationResult.Valid("https://edutrack.local/"),
            EduTrackUrlValidator.validateAndNormalize("edutrack.local")
        )
        assertEquals(
            UrlValidationResult.Valid("https://10.0.2.2:3001/"),
            EduTrackUrlValidator.validateAndNormalize("10.0.2.2:3001")
        )
    }

    @Test
    fun urlValidator_rejectsDangerousOrMalformedUrls() {
        val invalidInputs = listOf(
            "",
            "   ",
            "https://192.168.1.61:3001/has space",
            "javascript:alert(1)",
            "file:///etc/passwd",
            "content://com.android.providers/file",
            "data:text/html,<h1>Hi</h1>",
            "intent://scan/#Intent;end",
            "ftp://192.168.1.61/",
            "https://user:pass@192.168.1.61:3001/",
            "https://192.168.1.61:99999/",
            "https://:3001/"
        )
        invalidInputs.forEach { input ->
            assertTrue(
                "Expected '$input' to be invalid",
                EduTrackUrlValidator.validateAndNormalize(input) is UrlValidationResult.Invalid
            )
        }
    }

    @Test
    fun urlGuard_allowsActiveOriginAndBlocksExternalUrls() {
        val activeUrl = "https://192.168.1.61:3001/"

        assertTrue(EduTrackUrlGuard.isAllowed("https://192.168.1.61:3001/", activeUrl))
        assertTrue(EduTrackUrlGuard.isAllowed("https://192.168.1.61:3001/student/dashboard", activeUrl))
        assertFalse(EduTrackUrlGuard.isAllowed("https://192.168.1.61:8085/", activeUrl))
        assertFalse(EduTrackUrlGuard.isAllowed("https://google.com/", activeUrl))
        assertFalse(EduTrackUrlGuard.isAllowed("file:///android_asset/index.html", activeUrl))

        val customDomain = "http://edutrack.local/"
        assertTrue(EduTrackUrlGuard.isAllowed("https://edutrack.local/register", customDomain))
        assertFalse(EduTrackUrlGuard.isAllowed("https://other.local/register", customDomain))
    }
}
