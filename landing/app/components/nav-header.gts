import Component from '@glimmer/component';
import type Owner from '@ember/owner';
import { tracked } from '@glimmer/tracking';
import { on } from '@ember/modifier';

export default class NavHeader extends Component {
  @tracked mobileMenuOpen = false;
  @tracked scrollProgress = 0;

  constructor(owner: Owner, args: Record<string, never>) {
    super(owner, args);
    if (typeof window !== 'undefined') {
      window.addEventListener('scroll', this.handleScroll, { passive: true });
    }
  }

  willDestroy(): void {
    super.willDestroy();
    if (typeof window !== 'undefined') {
      window.removeEventListener('scroll', this.handleScroll);
    }
  }

  handleScroll = (): void => {
    const doc = document.documentElement;
    const total = doc.scrollHeight - doc.clientHeight;
    this.scrollProgress = total > 0 ? Math.min(100, (window.scrollY / total) * 100) : 0;
  };

  toggleMenu = (): void => {
    this.mobileMenuOpen = !this.mobileMenuOpen;
  };

  closeMenu = (): void => {
    this.mobileMenuOpen = false;
  };

  get progressStyle(): string {
    return `width: ${this.scrollProgress}%`;
  }

  <template>
    <div
      class="edai-progress-track"
      role="progressbar"
      aria-label="Page reading progress"
    >
      <div class="edai-progress-fill" style={{this.progressStyle}}></div>
    </div>

    <header class="edai-header">
      <div class="edai-container">
        <nav class="edai-nav" aria-label="Primary navigation">
          <a href="#top" class="edai-brand">
            <img
              src="/favicon.svg?v=2"
              alt="EdAI"
              width="34"
              height="34"
              class="edai-brand-icon"
            />
            <span class="edai-brand-name">EdAI</span>
            <span class="edai-brand-pill">Academic OS</span>
          </a>

          <div class="edai-nav-links">
            <a href="#rag-loop" class="edai-nav-link">Live RAG Loop</a>
            <a href="#roles" class="edai-nav-link">For Campuses</a>
            <a href="#campus-os" class="edai-nav-link">Campus OS</a>
            <a href="#pilot" class="edai-nav-link">Request Pilot</a>
          </div>

          <div class="edai-nav-actions">
            <a
              href="#pilot"
              class="edai-btn edai-btn-primary edai-nav-desktop-cta"
            >
              Book Institution Pilot
            </a>
            <button
              type="button"
              class="edai-menu-btn"
              aria-label="Toggle navigation menu"
              aria-expanded={{if this.mobileMenuOpen "true" "false"}}
              {{on "click" this.toggleMenu}}
            >
              {{#if this.mobileMenuOpen}}
                ✕
              {{else}}
                ☰
              {{/if}}
            </button>
          </div>
        </nav>
      </div>

      {{#if this.mobileMenuOpen}}
        <div class="edai-mobile-drawer">
          <a href="#rag-loop" {{on "click" this.closeMenu}}>Live RAG Loop</a>
          <a href="#roles" {{on "click" this.closeMenu}}>For Campuses</a>
          <a href="#campus-os" {{on "click" this.closeMenu}}>Campus OS</a>
          <a href="#pilot" {{on "click" this.closeMenu}}>Book Institution Pilot</a>
        </div>
      {{/if}}
    </header>
  </template>
}
