import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Title } from '@angular/platform-browser';
import { RouterModule } from '@angular/router';
import { OctorLogoComponent } from '../shared/octor-logo.component';
import { DemoPlayerComponent } from './demo-player.component';
import { AuthService } from '../../services/auth.service';
import { DemoGuide, DemoService, FALLBACK_PLAN, PublicPlan, formatTokenLimit } from '../../services/demo.service';

/** Landing pública em `/`: proposta, guia demo aberto sem login, como funciona, planos, dúvidas e contato. */
@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterModule, OctorLogoComponent, DemoPlayerComponent],
  template: `
    <a class="skip-link" href="#conteudo">Pular para o conteúdo</a>
    <div class="landing">
      <header class="site-header">
        <div class="container header-row">
          <a routerLink="/" class="brand" aria-label="OCTOR, página inicial"><app-octor-logo [width]="124"></app-octor-logo></a>
          <nav class="desktop-nav" aria-label="Navegação principal">
            <a href="#como-funciona">Como funciona</a>
            <a routerLink="/demo">Guia de exemplo</a>
            <a href="#planos">Planos</a>
            <a href="#perguntas">Perguntas</a>
          </nav>
          <div class="header-actions">
            @if (!loggedIn) { <a class="text-link" routerLink="/login">Entrar</a> }
            <a class="btn primary small" [routerLink]="loggedIn ? '/guides' : '/register'">{{loggedIn ? 'Abrir meus guias' : 'Criar conta grátis'}}</a>
            <button type="button" class="menu-toggle" (click)="menuOpen = !menuOpen" [attr.aria-expanded]="menuOpen" aria-controls="menu-mobile" aria-label="Abrir menu">
              <span aria-hidden="true">☰</span>
            </button>
          </div>
        </div>
        @if (menuOpen) {
          <div id="menu-mobile" class="mobile-drawer">
            <nav aria-label="Menu no celular">
              <a href="#como-funciona" (click)="menuOpen = false">Como funciona</a>
              <a routerLink="/demo" (click)="menuOpen = false">Guia de exemplo</a>
              <a href="#planos" (click)="menuOpen = false">Planos</a>
              <a href="#perguntas" (click)="menuOpen = false">Perguntas</a>
              @if (!loggedIn) { <a routerLink="/login" (click)="menuOpen = false">Entrar</a> }
            </nav>
            <a class="btn primary drawer-cta" [routerLink]="loggedIn ? '/guides' : '/register'" (click)="menuOpen = false">{{loggedIn ? 'Abrir meus guias' : 'Criar conta grátis'}}</a>
          </div>
        }
      </header>

      <main id="conteudo">
        <section class="hero">
          <div class="container hero-grid">
            <div class="hero-copy">
              <p class="eyebrow">Guias visuais e treinamento no navegador</p>
              <h1>Transforme qualquer processo em um passo a passo que a sua equipe consegue seguir.</h1>
              <p class="lead">O OCTOR grava suas ações no navegador e monta o guia com capturas e instruções. Compartilhe o link ou transforme em treinamento.</p>
              <div class="hero-actions">
                <a class="btn primary" [routerLink]="loggedIn ? '/guides' : '/register'">{{loggedIn ? 'Abrir meus guias' : 'Criar conta grátis'}}</a>
                <a class="btn secondary" href="#guia-demo">Ver guia de exemplo</a>
              </div>
              <p class="trust">Plano {{plan.name}} com até {{plan.max_guides}} guias e {{tokenLabel}}. Sem cartão de crédito.</p>
            </div>
            <div class="hero-visual" aria-hidden="true">
              <div class="mock-window">
                <div class="mock-bar"><span></span><span></span><span></span></div>
                <div class="mock-body">
                  <div class="mock-step"><b>1</b><div><i></i><i class="short"></i></div></div>
                  <div class="mock-step"><b>2</b><div><i></i><i class="short"></i></div></div>
                  <div class="mock-step active"><b>3</b><div><i></i><i class="short"></i></div></div>
                  <div class="mock-cursor"></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="guia-demo" class="section demo-section" aria-labelledby="demo-heading">
          <div class="container narrow">
            <h2 id="demo-heading" class="section-title">Veja um guia de exemplo, sem login</h2>
            <p class="section-lead">Percorra o guia "Como cadastrar um produto", criado com dados fictícios da Loja Exemplo.</p>
            @if (demoLoading) {
              <div class="demo-skeleton" aria-busy="true" aria-label="Carregando o guia de exemplo">
                <div class="sk-line w40"></div><div class="sk-image"></div><div class="sk-line"></div><div class="sk-line w70"></div>
              </div>
            } @else if (demoError || !demo) {
              <div class="demo-error" role="alert">
                <p>O guia de exemplo não carregou agora.</p>
                <button type="button" class="btn secondary" (click)="loadDemo()">Tentar novamente</button>
              </div>
            } @else {
              <app-demo-player [title]="demo.title" [steps]="demo.steps"></app-demo-player>
            }
          </div>
        </section>

        <section id="como-funciona" class="section alt" aria-labelledby="como-heading">
          <div class="container">
            <h2 id="como-heading" class="section-title">Como funciona</h2>
            <div class="how-grid">
              <article class="how-card">
                <span class="how-icon" aria-hidden="true">●</span>
                <h3>Grave</h3>
                <p>Faça a tarefa uma vez com a extensão OCTOR ligada no seu navegador.</p>
              </article>
              <article class="how-card">
                <span class="how-icon" aria-hidden="true">✦</span>
                <h3>Ficou pronto</h3>
                <p>O OCTOR organiza os passos, escreve as instruções e guarda as capturas.</p>
              </article>
              <article class="how-card">
                <span class="how-icon" aria-hidden="true">➜</span>
                <h3>Compartilhe</h3>
                <p>Envie o link do guia ou transforme em treinamento com quiz no final.</p>
              </article>
            </div>
          </div>
        </section>

        <section class="section" aria-labelledby="editor-heading">
          <div class="container">
            <h2 id="editor-heading" class="section-title">Seus guias ficam prontos para editar e publicar.</h2>
            <figure class="editor-figure">
              <img src="/demo/editor-preview.svg" width="1280" height="720" loading="lazy" decoding="async"
                   alt="Ilustração do editor do OCTOR com a lista de passos de um guia, a captura de tela selecionada e o campo de instrução.">
              <figcaption>Ilustração do editor: passos, capturas e instruções no mesmo lugar.</figcaption>
            </figure>
          </div>
        </section>

        <section class="section alt" aria-labelledby="publico-heading">
          <div class="container">
            <h2 id="publico-heading" class="section-title">Para quem é</h2>
            <div class="audience-grid">
              <article class="audience-card"><h3>Quem cria</h3><p>Times de operação, suporte e produto que explicam tarefas todos os dias.</p></article>
              <article class="audience-card"><h3>Quem segue</h3><p>Colegas novos ou clientes que precisam executar o processo sem adivinhar.</p></article>
              <article class="audience-card"><h3>Quem coordena</h3><p>Líderes que padronizam o jeito de fazer e acompanham treinamentos concluídos.</p></article>
            </div>
          </div>
        </section>

        <section id="planos" class="section" aria-labelledby="planos-heading">
          <div class="container">
            <h2 id="planos-heading" class="section-title">Planos</h2>
            <p class="section-lead">Na v1 não há cobrança, checkout nem plano pago com preço fechado.</p>
            <div class="plans-grid">
              <article class="plan-card featured">
                <h3>{{plan.name}}</h3>
                <p class="price">{{plan.price}}</p>
                <ul>
                  <li>Até {{plan.max_guides}} guias</li>
                  <li>{{tokenLabel}}</li>
                  <li>Extensão OCTOR para gravar no navegador</li>
                  <li>Sem cartão de crédito e sem cobrança</li>
                </ul>
                <a class="btn primary" [routerLink]="loggedIn ? '/guides' : '/register'">{{loggedIn ? 'Abrir meus guias' : 'Criar conta grátis'}}</a>
              </article>
              <article class="plan-card">
                <h3>Pilotos sob convite</h3>
                <p class="price">Sob consulta</p>
                <ul>
                  <li>Acompanhamento próximo para equipes</li>
                  <li>Condições combinadas diretamente com o OCTOR</li>
                  <li>Sem pagamento automático pelo site</li>
                </ul>
                <a class="btn secondary" [href]="'mailto:' + supportEmail + '?subject=' + pilotSubject">Falar sobre um piloto</a>
              </article>
            </div>
          </div>
        </section>

        <section id="perguntas" class="section alt" aria-labelledby="faq-heading">
          <div class="container narrow">
            <h2 id="faq-heading" class="section-title">Perguntas frequentes</h2>
            <div class="faq">
              @for (item of faqItems; track item.q; let i = $index) {
                <div class="faq-item">
                  <h3>
                    <button type="button" (click)="toggleFaq(i)" [attr.aria-expanded]="expanded === i" [attr.aria-controls]="'faq-' + i">
                      <span>{{item.q}}</span><span aria-hidden="true">{{expanded === i ? '−' : '+'}}</span>
                    </button>
                  </h3>
                  <div *ngIf="expanded === i" [id]="'faq-' + i" class="faq-answer" role="region"><p>{{item.a}}</p></div>
                </div>
              }
            </div>
          </div>
        </section>

        <section class="section final-cta">
          <div class="container narrow">
            <h2>Crie seu primeiro guia hoje.</h2>
            <p>Grave uma tarefa, revise as instruções e compartilhe com quem precisa aprender.</p>
            <div class="hero-actions center">
              <a class="btn light" [routerLink]="loggedIn ? '/guides' : '/register'">{{loggedIn ? 'Abrir meus guias' : 'Criar conta grátis'}}</a>
              <a class="btn outline-light" href="#guia-demo">Ver guia de exemplo</a>
            </div>
          </div>
        </section>
      </main>

      <footer class="site-footer">
        <div class="container footer-row">
          <a routerLink="/" aria-label="OCTOR, página inicial"><app-octor-logo [width]="110"></app-octor-logo></a>
          <nav aria-label="Rodapé">
            <a routerLink="/privacidade">Política de Privacidade</a>
            <a [href]="'mailto:' + supportEmail">Contato</a>
          </nav>
          <p>© 2026 OCTOR</p>
        </div>
      </footer>
    </div>
  `,
  styles: [`
    :host { display: block; background: #f8fafc; color: #0f172a; font: 16px/1.6 Inter, system-ui, sans-serif; }
    .landing { min-height: 100vh; display: flex; flex-direction: column; }
    .container { width: 100%; max-width: 1120px; margin: 0 auto; padding: 0 20px; box-sizing: border-box; }
    .container.narrow { max-width: 880px; }
    .skip-link { position: absolute; left: -999px; top: 8px; background: #0b5cab; color: #fff; padding: 8px 12px; border-radius: 8px; z-index: 20; }
    .skip-link:focus { left: 8px; }
    a { color: #0b5cab; }
    a:focus-visible, button:focus-visible { outline: 3px solid #0b5cab; outline-offset: 2px; }
    .site-header { position: sticky; top: 0; z-index: 10; background: rgba(255,255,255,.96); border-bottom: 1px solid #e2e8f0; backdrop-filter: blur(6px); }
    .header-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 68px; }
    .brand { display: inline-flex; align-items: center; text-decoration: none; }
    .desktop-nav { display: flex; gap: 22px; font-size: 15px; }
    .desktop-nav a { color: #1e293b; text-decoration: none; font-weight: 500; }
    .desktop-nav a:hover { color: #0b5cab; text-decoration: underline; }
    .header-actions { display: flex; align-items: center; gap: 12px; }
    .text-link { font-weight: 600; text-decoration: none; }
    .btn { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 10px 20px; border-radius: 10px; font: inherit; font-weight: 700; text-decoration: none; cursor: pointer; border: 1px solid transparent; text-align: center; }
    .btn.small { min-height: 40px; padding: 8px 14px; font-size: 14px; }
    .btn.primary { background: #0b5cab; color: #fff; border-color: #0b5cab; }
    .btn.primary:hover { background: #094c8f; }
    .btn.secondary { background: #fff; color: #0b5cab; border-color: #0b5cab; }
    .btn.secondary:hover { background: #eaf3fc; }
    .btn.light { background: #fff; color: #0b3d6e; }
    .btn.outline-light { background: transparent; color: #fff; border-color: #fff; }
    .menu-toggle { display: none; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; width: 42px; height: 42px; font-size: 20px; cursor: pointer; color: #0f172a; }
    .mobile-drawer { display: none; }
    .hero { background: linear-gradient(160deg, #eef6ff 0%, #f8fafc 70%); padding: clamp(36px, 6vw, 72px) 0; border-bottom: 1px solid #e2e8f0; }
    .hero-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, .85fr); gap: clamp(24px, 5vw, 56px); align-items: center; }
    .eyebrow { margin: 0 0 10px; color: #0b5cab; font-weight: 700; font-size: 13px; letter-spacing: .06em; text-transform: uppercase; }
    h1 { margin: 0 0 16px; font-size: clamp(30px, 4.6vw, 50px); line-height: 1.1; letter-spacing: -.035em; }
    .lead { margin: 0 0 24px; font-size: clamp(17px, 2vw, 19px); color: #334155; max-width: 56ch; }
    .hero-actions { display: flex; flex-wrap: wrap; gap: 12px; }
    .hero-actions.center { justify-content: center; }
    .trust { margin: 16px 0 0; color: #475569; font-size: 14px; }
    .hero-visual { min-width: 0; }
    .mock-window { background: #fff; border: 1px solid #cbd5e1; border-radius: 16px; box-shadow: 0 24px 50px rgba(15, 23, 42, .12); overflow: hidden; transform: rotate(1.2deg); }
    .mock-bar { display: flex; gap: 6px; padding: 12px; background: #e8eef5; }
    .mock-bar span { width: 10px; height: 10px; border-radius: 50%; background: #94a3b8; }
    .mock-body { position: relative; padding: 18px; display: grid; gap: 10px; background: #f8fafc; }
    .mock-step { display: flex; gap: 10px; align-items: center; background: #fff; border: 1px solid #dbe4ee; border-radius: 10px; padding: 10px 12px; }
    .mock-step b { display: grid; place-items: center; width: 26px; height: 26px; border-radius: 8px; background: #e0edf9; color: #0b5cab; font-size: 12px; flex: none; }
    .mock-step i { display: block; height: 8px; border-radius: 99px; background: #cbd5e1; margin: 4px 0; width: 150px; max-width: 100%; }
    .mock-step i.short { width: 96px; background: #e2e8f0; }
    .mock-step.active { border-color: #0b5cab; box-shadow: 0 0 0 2px #dbeafe; }
    .mock-step.active b { background: #0b5cab; color: #fff; }
    .mock-cursor { position: absolute; right: 34px; bottom: 28px; width: 0; height: 0; border-left: 11px solid #0b5cab; border-bottom: 16px solid transparent; transform: rotate(-18deg); filter: drop-shadow(0 2px 2px rgba(0,0,0,.2)); }
    .section { padding: clamp(40px, 6vw, 72px) 0; }
    .section.alt { background: #eef4fa; }
    .section-title { margin: 0 0 10px; font-size: clamp(24px, 3vw, 34px); line-height: 1.2; letter-spacing: -.025em; }
    .section-lead { margin: 0 0 22px; color: #475569; max-width: 62ch; }
    .demo-section { background: #f8fafc; }
    .demo-skeleton { background: #fff; border: 1px solid #d7e0ea; border-radius: 18px; padding: 22px; }
    .sk-line { height: 14px; border-radius: 99px; background: #e2e8f0; margin-bottom: 10px; animation: pulse 1.4s ease-in-out infinite; }
    .sk-line.w40 { width: 40%; } .sk-line.w70 { width: 70%; }
    .sk-image { aspect-ratio: 16 / 9; border-radius: 12px; background: #e2e8f0; margin-bottom: 14px; animation: pulse 1.4s ease-in-out infinite; }
    @keyframes pulse { 50% { opacity: .55; } }
    .demo-error { background: #fff; border: 1px solid #d7e0ea; border-radius: 14px; padding: 22px; }
    .demo-error p { margin: 0 0 12px; }
    .how-grid, .audience-grid, .plans-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 18px; margin-top: 20px; }
    .plans-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 820px; }
    .how-card, .audience-card, .plan-card { background: #fff; border: 1px solid #dbe4ee; border-radius: 16px; padding: 22px; }
    .how-card h3, .audience-card h3, .plan-card h3 { margin: 0 0 6px; font-size: 19px; }
    .how-card p, .audience-card p { margin: 0; color: #475569; }
    .how-icon { display: inline-grid; place-items: center; width: 38px; height: 38px; border-radius: 10px; background: #e0edf9; color: #0b5cab; font-size: 18px; margin-bottom: 10px; }
    .editor-figure { margin: 20px 0 0; }
    .editor-figure img { display: block; width: 100%; height: auto; border-radius: 16px; border: 1px solid #d7e0ea; background: #fff; }
    .editor-figure figcaption { margin-top: 8px; color: #475569; font-size: 14px; }
    .plan-card.featured { border-color: #0b5cab; box-shadow: 0 0 0 2px #dbeafe; }
    .plan-card .price { margin: 0 0 12px; font-size: 22px; font-weight: 700; color: #0b3d6e; }
    .plan-card ul { margin: 0 0 18px; padding-left: 20px; color: #334155; }
    .plan-card li { margin-bottom: 6px; }
    .faq { border-top: 1px solid #cbd5e1; }
    .faq-item { border-bottom: 1px solid #cbd5e1; }
    .faq-item h3 { margin: 0; font-size: 17px; }
    .faq-item button { width: 100%; display: flex; justify-content: space-between; gap: 12px; align-items: center; background: transparent; border: 0; padding: 16px 4px; font: inherit; font-weight: 600; color: #0f172a; text-align: left; cursor: pointer; }
    .faq-answer p { margin: 0 0 16px; padding: 0 4px; color: #334155; }
    .final-cta { background: #13233a; color: #fff; text-align: center; }
    .final-cta h2 { margin: 0 0 8px; font-size: clamp(26px, 3.4vw, 36px); letter-spacing: -.025em; }
    .final-cta p { margin: 0 0 22px; color: #dbe7f3; }
    .final-cta a:focus-visible { outline-color: #fff; }
    .site-footer { background: #0f1c2e; color: #dbe7f3; padding: 26px 0; }
    .footer-row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px; font-size: 14px; }
    .footer-row nav { display: flex; gap: 18px; flex-wrap: wrap; }
    .footer-row a { color: #dbe7f3; }
    .footer-row p { margin: 0; }
    .site-footer app-octor-logo { --brand-logo-filter: invert(1); }
    @media (max-width: 900px) {
      .desktop-nav { display: none; }
      .menu-toggle { display: inline-grid; place-items: center; }
      .header-actions .text-link, .header-actions .btn { display: none; }
      .mobile-drawer { display: flex; flex-direction: column; gap: 14px; padding: 14px 20px 20px; border-top: 1px solid #e2e8f0; background: #fff; }
      .mobile-drawer nav { display: grid; gap: 4px; }
      .mobile-drawer nav a { padding: 12px 6px; color: #0f172a; text-decoration: none; font-weight: 600; border-radius: 8px; }
      .mobile-drawer nav a:hover { background: #f1f5f9; }
      .drawer-cta { width: 100%; }
      .hero-grid { grid-template-columns: minmax(0, 1fr); }
      .hero-visual { display: none; }
      .how-grid, .audience-grid, .plans-grid { grid-template-columns: minmax(0, 1fr); }
    }
    @media (max-width: 480px) {
      .container { padding: 0 16px; }
      .hero-actions .btn { width: 100%; }
      .footer-row { flex-direction: column; align-items: flex-start; }
    }
    @media (prefers-reduced-motion: reduce) {
      * { animation: none !important; transition: none !important; }
    }
  `],
})
export class LandingComponent implements OnInit {
  readonly supportEmail = 'suporte@octor.app.br';
  readonly pilotSubject = encodeURIComponent('Piloto OCTOR');
  loggedIn = false;
  menuOpen = false;
  expanded = -1;
  plan: PublicPlan = FALLBACK_PLAN;
  demo: DemoGuide | null = null;
  demoLoading = true;
  demoError = false;

  constructor(private auth: AuthService, private demoService: DemoService, private title: Title) {}

  ngOnInit(): void {
    this.loggedIn = this.auth.isAuthenticated();
    this.title.setTitle('OCTOR · Transforme processos em guias passo a passo');
    this.loadDemo();
    this.demoService.getPlan().subscribe({
      next: plan => { if (plan && typeof plan.max_guides === 'number') this.plan = plan; },
      error: () => {},
    });
  }

  get tokenLabel(): string {
    return formatTokenLimit(this.plan.daily_ai_tokens);
  }

  get faqItems(): { q: string; a: string }[] {
    return [
      { q: 'Preciso instalar algo?',
        a: 'Para criar seus próprios guias, sim: a extensão OCTOR no Chrome. Para seguir o guia de exemplo nesta página, não é preciso instalar nada.' },
      { q: 'Funciona em qualquer site?',
        a: 'Nos sites que você escolher. A extensão só age quando você inicia uma gravação; o Me guie só atua em domínios que você autorizar.' },
      { q: 'É grátis?',
        a: `Sim. O plano ${this.plan.name} inclui até ${this.plan.max_guides} guias e ${this.tokenLabel}. Na v1 não há cobrança nem cartão de crédito.` },
      { q: 'Preciso de cartão?',
        a: 'Não. Criar conta e usar o plano Free não pede cartão de crédito.' },
      { q: 'Meus guias são públicos?',
        a: 'Não. Seus guias ficam na sua conta; só quem você convidar ou compartilhar consegue acessar.' },
    ];
  }

  loadDemo(): void {
    this.demoLoading = true;
    this.demoError = false;
    this.demoService.getDemo().subscribe({
      next: demo => { this.demo = demo; this.demoLoading = false; },
      error: () => { this.demoError = true; this.demoLoading = false; },
    });
  }

  toggleFaq(index: number): void {
    this.expanded = this.expanded === index ? -1 : index;
  }
}
