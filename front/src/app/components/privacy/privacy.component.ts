import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { RouterModule } from '@angular/router';
import { OctorLogoComponent } from '../shared/octor-logo.component';

/**
 * Política de Privacidade pública, sem login.
 * O conteúdo abaixo foi redigido a partir do que o código faz hoje. Enquanto a revisão jurídica e os dados do
 * controlador não forem confirmados, a página se identifica como rascunho e não deve ser usada na Chrome Web Store.
 */
@Component({
  selector: 'app-privacy',
  standalone: true,
  imports: [CommonModule, RouterModule, OctorLogoComponent],
  template: `
  <main class="privacy-shell">
    <header><a routerLink="/login" aria-label="Ir para o acesso do OCTOR"><app-octor-logo></app-octor-logo></a><a class="back" routerLink="/login">Voltar ao acesso</a></header>
    <article>
      <p class="kicker">Documento público</p>
      <h1>Política de Privacidade do OCTOR</h1>
      <p class="meta">Versão 1.0 · Vigente a partir de 28/12/2026</p>
      <p class="draft" *ngIf="draft"><strong>Documento em revisão jurídica.</strong> Esta versão descreve o tratamento de dados conforme o funcionamento atual do produto. Dados cadastrais do controlador, prazos de retenção e lista contratual de operadores serão confirmados antes da publicação oficial.</p>

      <h2>1. Quem somos e como falar conosco</h2>
      <p>O OCTOR é uma plataforma para gravar procedimentos no navegador, transformá-los em guias passo a passo e usá-los em treinamentos. O responsável pelo tratamento dos dados é o OCTOR. Dúvidas, pedidos e solicitações sobre dados pessoais podem ser enviados para <a href="mailto:suporte&#64;octor.app.br">suporte&#64;octor.app.br</a>.</p>

      <h2>2. Quais dados tratamos</h2>
      <ul>
        <li><strong>Conta:</strong> nome, nome de usuário, e-mail e senha (armazenada apenas como hash). Quando você entra com o Google, recebemos identificador, nome, e-mail e foto pública do perfil. Foto de perfil e preferências são opcionais.</li>
        <li><strong>Gravações e guias:</strong> endereços de páginas, seletores e rótulos de elementos, textos de instrução, capturas de tela feitas por você e trechos do contexto da página necessários para explicar cada passo. Capturas podem mostrar dados pessoais visíveis; a extensão ignora campos de senha, mas você deve revisar o material antes de compartilhar.</li>
        <li><strong>Voz:</strong> quando você opta por narrar um passo, o áudio do microfone é gravado e enviado à plataforma para virar narração do guia.</li>
        <li><strong>Treinamentos:</strong> progresso, respostas de quiz, nota, tempo de conclusão e avaliação (estrelas e comentário opcional).</li>
        <li><strong>Uso e suporte:</strong> registros técnicos de acesso e de consumo de IA, mensagens de suporte e relatos de erro enviados por você.</li>
      </ul>

      <h2>3. Para que usamos e com qual fundamento</h2>
      <ul>
        <li><strong>Prestar o serviço contratado:</strong> autenticar sua conta, armazenar e exibir guias, treinamentos e seu progresso (execução de contrato).</li>
        <li><strong>Gerar conteúdo com IA:</strong> enviar textos, seletores e capturas indicados por você aos provedores de IA configurados, apenas quando você solicita a geração (execução de contrato).</li>
        <li><strong>Voz:</strong> tratar o áudio somente após você iniciar a gravação (consentimento, que pode ser retirado apagando a narração).</li>
        <li><strong>Segurança e melhoria:</strong> prevenir abuso, aplicar limites de uso e corrigir falhas (legítimo interesse, com dados minimizados).</li>
      </ul>

      <h2>4. Com quem compartilhamos</h2>
      <p>Não vendemos dados pessoais. Compartilhamos apenas o necessário com operadores que sustentam o serviço:</p>
      <ul>
        <li><strong>Hospedagem e banco de dados:</strong> Google Cloud, onde rodam a aplicação, o banco PostgreSQL e os arquivos enviados.</li>
        <li><strong>Provedores de IA:</strong> Google (Gemini) e OpenAI, quando configurados como provedores de geração de texto, narração ou análise de capturas. A chave de API fica no servidor.</li>
        <li><strong>Login Google:</strong> usado somente se você escolher entrar com o Google.</li>
        <li><strong>E-mail transacional:</strong> usado para mensagens de conta, como convites e redefinição de senha.</li>
      </ul>
      <p>Alguns desses operadores podem tratar dados fora do Brasil. Nesses casos, a transferência segue as salvaguardas contratuais e legais aplicáveis.</p>

      <h2>5. O que a extensão acessa</h2>
      <p>A extensão OCTOR só age quando você inicia uma gravação, um treinamento ou o Me guie. Para funcionar em sistemas variados, ela declara acesso a páginas em HTTP e HTTPS. O acesso ao conteúdo da página serve para identificar elementos, destacar controles e capturar a tela durante uma gravação. O Me guie só abre os domínios que você confirmar no diálogo de autorização. Tokens de sessão ficam no armazenamento local do Chrome, fora do alcance de páginas da web.</p>

      <h2>6. Por quanto tempo guardamos</h2>
      <p>Mantemos os dados enquanto sua conta estiver ativa ou até que você os exclua. Você pode excluir guias, manuais e treinamentos pelas próprias telas quando a função estiver disponível, e pode pedir a exclusão da conta e dos dados associados pelo e-mail de contato. Cópias de segurança são mantidas por prazo limitado até a rotação e não são usadas para outras finalidades.</p>

      <h2>7. Seus direitos</h2>
      <p>Nos termos da LGPD, você pode pedir confirmação de tratamento, acesso, correção, portabilidade, informação sobre compartilhamento, revogação de consentimento e exclusão dos dados. Envie o pedido pelo e-mail de contato; podemos pedir uma forma de confirmar sua identidade antes de atender.</p>

      <h2>8. Segurança</h2>
      <p>O tráfego entre navegador, extensão e servidor usa HTTPS. O acesso aos dados exige autenticação e cada guia, espaço de trabalho e treinamento respeita as permissões definidas na plataforma. Chaves de provedores de IA e chaves próprias enviadas por usuários ficam no servidor, cifradas quando aplicável. Nenhum sistema é imune a incidentes; se houver um incidente relevante, comunicaremos os titulares e a ANPD conforme a lei.</p>

      <h2>9. Alterações desta política</h2>
      <p>Quando este documento mudar de forma relevante, atualizaremos a data de vigência e a versão e destacaremos a mudança na plataforma. O uso continuado após a entrada em vigor significa aceite da versão atualizada.</p>

      <h2>10. Contato</h2>
      <p>E-mail: <a href="mailto:suporte&#64;octor.app.br">suporte&#64;octor.app.br</a></p>
    </article>
    <footer><a routerLink="/login">Acesso</a><span>OCTOR</span></footer>
  </main>`,
  styles: [`
    :host{display:block;min-height:100vh;background:var(--bg-page,var(--bg-main,#f8fafc));color:var(--text-main,#0f172a)}
    .privacy-shell{max-width:860px;margin:0 auto;padding:28px 20px 56px}
    header,footer{display:flex;align-items:center;justify-content:space-between;gap:16px}
    header{margin-bottom:32px}
    header a{display:inline-block;max-width:220px;text-decoration:none}
    .back,footer a{color:var(--primary,#0284c7);font-weight:600;text-decoration:none}
    article{background:var(--bg-surface,#fff);border:1px solid var(--border-color,#e2e8f0);border-radius:18px;padding:clamp(20px,4vw,44px)}
    .kicker{text-transform:uppercase;letter-spacing:.08em;font-size:12px;font-weight:700;color:var(--primary,#0284c7);margin:0 0 8px}
    h1{font-size:clamp(26px,4vw,36px);line-height:1.2;margin:0 0 8px}
    .meta{color:var(--text-muted,#64748b);font-size:14px;margin:0 0 22px}
    .draft{border:1px solid var(--warning,#d97706);background:color-mix(in srgb,var(--warning,#d97706) 10%,transparent);border-radius:12px;padding:14px 16px;font-size:15px}
    h2{font-size:19px;margin:30px 0 10px}
    p,li{font-size:16px;line-height:1.65}
    ul{padding-left:22px;margin:8px 0}
    li{margin-bottom:8px}
    a{color:var(--primary,#0284c7)}
    footer{margin-top:24px;color:var(--text-muted,#64748b);font-size:14px}
  `],
})
export class PrivacyComponent {
  /** Vira false somente depois da revisão jurídica e do preenchimento dos dados do controlador. */
  readonly draft = true;
}
