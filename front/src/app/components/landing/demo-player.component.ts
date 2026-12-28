import { Component, Input } from '@angular/core';
import { RouterModule } from '@angular/router';
import { DemoStep } from '../../services/demo.service';

/** Player somente leitura do guia de exemplo: teclado, leitor de tela e troca de passo anunciada. */
@Component({
  selector: 'app-demo-player',
  standalone: true,
  imports: [RouterModule],
  template: `
    <section class="demo" [attr.aria-label]="'Guia de exemplo: ' + title">
      <div class="demo-head">
        <div>
          <p class="kicker">Guia de exemplo · dados fictícios</p>
          <h2>{{title}}</h2>
        </div>
        <p class="counter" aria-live="polite">Passo {{index + 1}} de {{steps.length}}</p>
      </div>

      @if (!completed) {
        <div class="progress" role="progressbar" [attr.aria-valuemin]="1" [attr.aria-valuemax]="steps.length"
             [attr.aria-valuenow]="index + 1" aria-label="Progresso do guia de exemplo">
          <span [style.width.%]="((index + 1) / steps.length) * 100"></span>
        </div>
        @if (steps[index]; as step) {
          <figure>
            <img [src]="step.image" [alt]="step.image_alt" width="1280" height="720" loading="lazy" decoding="async">
          </figure>
          <div class="step-copy" aria-live="polite">
            <h3>{{step.order}}. {{step.title}}</h3>
            <p>{{step.text}}</p>
          </div>
          <div class="controls">
            <button type="button" class="secondary" (click)="previous()" [disabled]="index === 0">Anterior</button>
            @if (index < steps.length - 1) {
              <button type="button" class="primary" (click)="next()">Próximo</button>
            } @else {
              <button type="button" class="primary" (click)="complete()">Concluir</button>
            }
          </div>
        }
      } @else {
        <div class="done" role="status">
          <p class="done-title">Você concluiu o guia de exemplo.</p>
          <p>Gostou? Crie seus próprios guias passo a passo com o OCTOR.</p>
          <div class="controls">
            <button type="button" class="secondary" (click)="restart()">Ver de novo</button>
            <a class="primary" routerLink="/register">Criar conta grátis</a>
          </div>
        </div>
      }
    </section>
  `,
  styles: [`
    :host { display: block; }
    .demo { background: #fff; color: #0f172a; border: 1px solid #d7e0ea; border-radius: 18px; padding: clamp(16px, 3vw, 28px); box-shadow: 0 18px 50px rgba(15, 23, 42, .08); }
    .demo-head { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: flex-end; justify-content: space-between; margin-bottom: 12px; }
    .kicker { margin: 0 0 4px; color: #0b5cab; font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    h2 { margin: 0; font-size: clamp(20px, 2.6vw, 26px); line-height: 1.2; letter-spacing: -.02em; }
    .counter { margin: 0; color: #334155; font-weight: 600; font-size: 14px; }
    .progress { height: 8px; border-radius: 99px; background: #e2e8f0; overflow: hidden; margin-bottom: 14px; }
    .progress span { display: block; height: 100%; background: #0b5cab; border-radius: 99px; transition: width .2s ease; }
    figure { margin: 0 0 14px; border: 1px solid #d7e0ea; border-radius: 12px; overflow: hidden; background: #f1f5f9; aspect-ratio: 16 / 9; }
    figure img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .step-copy h3 { margin: 0 0 6px; font-size: 18px; line-height: 1.3; }
    .step-copy p { margin: 0; color: #334155; font-size: 16px; line-height: 1.6; }
    .controls { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 18px; }
    button, a.primary { font: inherit; font-weight: 700; min-height: 44px; padding: 10px 18px; border-radius: 10px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; text-decoration: none; }
    .primary { background: #0b5cab; color: #fff; border: 1px solid #0b5cab; }
    .primary:hover { background: #094c8f; }
    .secondary { background: #fff; color: #0b5cab; border: 1px solid #0b5cab; }
    .secondary:hover:not(:disabled) { background: #eaf3fc; }
    .secondary:disabled { color: #64748b; border-color: #cbd5e1; background: #f8fafc; cursor: not-allowed; }
    .done { padding: 22px; border-radius: 12px; background: #eef6ff; border: 1px solid #b9d7f3; }
    .done-title { margin: 0 0 4px; font-size: 20px; font-weight: 700; color: #0b3d6e; }
    .done p { margin: 0 0 6px; color: #334155; }
    button:focus-visible, a:focus-visible { outline: 3px solid #0b5cab; outline-offset: 2px; }
  `],
})
export class DemoPlayerComponent {
  @Input() title = 'Como cadastrar um produto';
  @Input() steps: DemoStep[] = [];
  index = 0;
  completed = false;

  next(): void {
    if (this.index < this.steps.length - 1) this.index += 1;
  }

  previous(): void {
    if (this.index > 0) this.index -= 1;
  }

  complete(): void {
    this.completed = true;
  }

  restart(): void {
    this.index = 0;
    this.completed = false;
  }
}
