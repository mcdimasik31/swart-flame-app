package com.swartflame.app
import org.junit.Assert.*
import org.junit.Test
class LinkTest {
    @Test fun permitsHttps() { assertTrue(safeHttps("https://example.com/book")) }
    @Test fun rejectsUnsafeLinks() { listOf("", "http://example.com", "javascript:alert(1)", "file:///data", "https://user@example.com", "https:///missing").forEach { assertFalse(it, safeHttps(it)) } }
}
