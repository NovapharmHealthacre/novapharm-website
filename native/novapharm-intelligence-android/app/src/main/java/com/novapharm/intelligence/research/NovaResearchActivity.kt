package com.novapharm.intelligence.research

import android.app.Activity
import android.os.Bundle

/**
 * Offline, read-only Android demonstration shell.
 * Not a signed production NovaPharm Intelligence application or a model service.
 * No network permission, medicine evidence, customer data or local persistent storage.
 */
class NovaResearchActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        showHome()
    }
    private var atlasOpen = false

    private fun showHome() {
        val returning = atlasOpen
        atlasOpen = false
        val home = NovaSparseCircuitResearchScreen.create(this, summary = null) {
            atlasOpen = true
            val atlas = NovaAtlasV3Screen.create(this, ::showHome)
            setContentView(atlas)
            atlas.revealDestination(returning = false)
        }
        setContentView(home)
        if (returning) home.revealDestination(returning = true)
    }

    @Deprecated("Compatibility with the existing research preview activity")
    override fun onBackPressed() {
        if (atlasOpen) showHome() else super.onBackPressed()
    }
}
