package com.swartflame.app

import org.junit.Assert.*
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.IOException

class CatalogValidationTest {
    private val valid = """{"schemaVersion":1,"news":[],"books":[{"id":"book-1","titleRu":"Книга","read":"https://example.com/book"}],"tracks":[],"author":{"name":"Swart Flame","links":[]}}"""
    @Test fun readsValidCatalog() {
        val catalog = Catalog.parseValidated(valid)
        assertEquals("Книга", catalog.books.single().title(true))
        assertEquals("https://example.com/book", catalog.books.single().read)
    }
    @Test fun rejectsUnsupportedSchema() {
        assertTrue(runCatching { Catalog.parseValidated(valid.replace("\"schemaVersion\":1","\"schemaVersion\":2")) }.isFailure)
    }
    @Test fun rejectsMissingSections() {
        assertTrue(runCatching { Catalog.parseValidated(valid.replace("\"tracks\":[],","")) }.isFailure)
    }
    @Test fun rejectsUnsafeUrl() {
        assertTrue(runCatching { Catalog.parseValidated(valid.replace("https://example.com/book","http://example.com/book")) }.isFailure)
    }
    @Test fun rejectsDuplicateIds() {
        val duplicate = valid.replace("\"tracks\":[]","\"tracks\":[{\"id\":\"a\",\"titleEn\":\"A\"},{\"id\":\"a\",\"titleEn\":\"B\"}]")
        assertTrue(runCatching { Catalog.parseValidated(duplicate) }.isFailure)
    }
    @Test fun keepsUtf8() {
        assertEquals("Пламя", CatalogStore.readLimited(ByteArrayInputStream("Пламя".toByteArray(Charsets.UTF_8))))
    }
    @Test(expected = IOException::class) fun rejectsOversize() {
        CatalogStore.readLimited(ByteArrayInputStream(ByteArray(CatalogStore.MAX_BYTES + 1)))
    }
}
