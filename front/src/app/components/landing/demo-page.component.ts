import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { RouterModule } from '@angular/router';
import { OctorLogoComponent } from '../shared/octor-logo.component';
import { DemoPlayerComponent } from './demo-player.component';
import { AuthService } from '../../services/auth.service';
import { DemoGuide, DemoService, FALLBACK_PLAN, PublicPlan, formatTokenLimit } from '../../services/demo.service';

/** Página pública `/demo`: guia de exemplo somente leitura, sem login e sem extensão. */
@Component({
  selector: 'app-demo-page',
  standalone: true,
  imports: [CommonModule, RouterModule, OctorLogoComponent, DemoPlayerComponent],
  template: `
    <div class="demo-page">
      <header>
        <div class="container header-row">
          <a routerLink="/" aria-label="OCTOR, página inicial"><app-octor-logo [width]="120"></app-octor-logo></a>
          <nav aria-label="Navegação">
            <a routerLink="/">Início</a>
            @if (loggedIn) { <a class="btn primary small" routerLink="/guides">Abrir meus guias</a> }
            @else { <a routerLink="/login">Entrar</a><a class="btn primary small" routerLink="/register">Criar conta grátis</a> }
          </nav>
        </div>
      </header>

      <main class="container narrow">
        <p class="eyebrow">Guia de exemplo · leitura sem login</p>
        <h1>Como cadastrar um produto</h1>
        <p class="lead">Um guia de exemplo com dados fictícios da Loja Exemplo. Percorra os passos para ver como fica um guia criado no OCTOR.</p>

        @if (loading) {
          <div class="demo-skeleton" aria-busy="true" aria-label="Carregando o guia de exemplo">
            <div class="sk-line w40"></div><div class="sk-image"></div><div class="sk-line"></div><div class="sk-line w70"></div>
          </div>
        } @else if (error || !demo) {
          <div class="demo-error" role="alert">
            <p>O guia de exemplo não carregou agora.</p>
            <button type="button" class="btn secondary" (click)="load()">Tentar novamente</button>
          </div>
        } @else {
          <app-demo-player [title]="demo.title" [steps]="demo.steps"></app-demo-player>
        }

        <aside class="signup">
          <p><strong>Gostou? Crie seus próprios guias.</strong></p>
          <p>Plano {{plan.name}} com até {{plan.max_guides}} guias e {{tokenLabel}}. Sem cartão de crédito.</p>
          <a class="btn primary" [routerLink]="loggedIn ? '/guides' : '/register'">{{loggedIn ? 'Abrir meus guias' : 'Criar conta grátis'}}</a>
        </aside>
      </main>

      <footer>
        <div class="container footer-row">
          <a routerLink="/privacidade">Política de Privacidade</a>
          <span>© 2026 OCTOR</span>
        </div>
      </footer>
    </div>
  `,
  styles: [`
    :host { display: block; background: #f8fafc; color: #0f172a; font: 16px/1.6 Inter, system-ui, sans-serif; }
    .demo-page { min-height: 100vh; display: flex; flex-direction: column; }
    .container { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 20px; box-sizing: border-box; }
    .container.narrow { max-width: 880px; flex: 1; padding-top: 28px; padding-bottom: 40px; }
    header { background: #fff; border-bottom: 1px solid #e2e8f0; }
    .header-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; min-height: 66px; }
    nav { display: flex; flex-wrap: wrap; align-items: center; gap: 14px; }
    a { color: #0b5cab; }
    .btn { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 8px 16px; border-radius: 10px; font-weight: 700; text-decoration: none; border: 1px solid transparent; }
    .btn.primary { background: #0b5cab; color: #fff; }
    .btn.primary:hover { background: #094c8f; }
    .btn.secondary { background: #fff; color: #0b5cab; border-color: #0b5cab; }
    .btn.small { min-height: 38px; padding: 6px 12px; font-size: 14px; }
    .eyebrow { margin: 0 0 6px; color: #0b5cab; font-weight: 700; font-size: 13px; letter-spacing: .06em; text-transform: uppercase; }
    h1 { margin: 0 0 8px; font-size: clamp(28px, 4vw, 40px); line-height: 1.15; letter-spacing: -.03em; }
    .lead { margin: 0 0 20px; color: #475569; max-width: 62ch; }
    .demo-skeleton { background: #fff; border: 1px solid #d7e0ea; border-radius: 18px; padding: 22px; }
    .sk-line { height: 14px; border-radius: 99px; background: #e2e8f0; margin-bottom: 10px; }
    .sk-line.w40 { width: 40%; } .sk-line.w70 { width: 70%; }
    .sk-image { aspect-ratio: 16 / 9; border-radius: 12px; background: #e2e8f0; margin-bottom: 14px; }
    .demo-error { background: #fff; border: 1px solid #d7e0ea; border-radius: 14px; padding: 22px; }
    .demo-error p { margin: 0 0 12px; }
    .signup { margin-top: 24px; background: #eef6ff; border: 1px solid #b9d7f3; border-radius: 16px; padding: 22px; }
    .signup p { margin: 0 0 8px; color: #334155; }
    .signup p strong { color: #0f172a; }
    footer { padding: 22px 0; border-top: 1px solid #e2e8f0; background: #fff; }
    .footer-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; font-size: 14px; color: #475569; }
    a:focus-visible, button:focus-visible { outline: 3px solid #0b5cab; outline-offset: 2px; }
    @media (max-width: 480px) { .container { padding: 0 16px; } }
  `],
})
export class DemoPageComponent implements OnInit {
  loggedIn = false;
  loading = true;
  error = false;
  demo: DemoGuide | null = null;
  plan: PublicPlan = FALLBACK_PLAN;

  constructor(private demoService: DemoService, private auth: AuthService, private title: Title) {}

  ngOnInit(): void {
    this.loggedIn = this.auth.isAuthenticated();
    this.title.setTitle('Guia de exemplo · OCTOR');
    this.load();
    this.demoService.getPlan().subscribe({
      next: plan => { if (plan && typeof plan.max_guides === 'number') this.plan = plan; },
      error: () => {},
    });
  }

  get tokenLabel(): string {
    return formatTokenLimit(this.plan.daily_ai_tokens);
  }

  load(): void {
    this.loading = true;
    this.error = false;
    this.demoService.getDemo().subscribe({
      next: demo => { this.demo = demo; this.loading = false; },
      error: () => { this.error = true; this.loading = false; },
    });
  }
}
