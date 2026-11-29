import { pageTitle } from 'ember-page-title';
import NavHeader from 'landing/components/nav-header';
import RagLoopSimulator from 'landing/components/rag-loop-simulator';
import RoleSwitcher from 'landing/components/role-switcher';
import CampusBento from 'landing/components/campus-bento';
import PilotSection from 'landing/components/pilot-section';

<template>
  {{pageTitle "EdAI — Grounded Academic Intelligence & Campus OS"}}

  <div id="top">
    <NavHeader />

    <main>
      <section class="edai-hero">
        <div class="edai-container edai-hero-grid">
          <div>
            <span class="edai-eyebrow">
              Multi-Tenant RAG • Expo + Supabase pgvector
            </span>
            <h1 class="edai-h1">
              Every syllabus, <em>finally</em> answerable.
            </h1>
            <p class="edai-lead">
              EdAI lets institutions onboard schools, faculty, and students into isolated course knowledge bases—where AI answers with exact citations, auto-flags missing topics as staff issues, and powers attendance, leaves, and online courses.
            </p>

            <div class="edai-cta-row">
              <a href="#pilot" class="edai-btn edai-btn-primary">
                Book Institution Pilot
              </a>
              <a href="#rag-loop" class="edai-btn edai-btn-secondary">
                Try Self-Healing RAG ↓
              </a>
            </div>

            <div class="edai-trust-strip">
              <span class="edai-trust-item">
                <span class="edai-dot"></span>
                Course-Locked Citations
              </span>
              <span class="edai-trust-item">
                <span class="edai-dot"></span>
                Auto-Flagged Gap Issues
              </span>
              <span class="edai-trust-item">
                <span class="edai-dot"></span>
                1-Click Faculty AI Polish
              </span>
            </div>
          </div>

          <RagLoopSimulator />
        </div>
      </section>

      <RoleSwitcher />
      <CampusBento />
      <PilotSection />
    </main>
  </div>
</template>
