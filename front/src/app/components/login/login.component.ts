import {OctorLogoComponent} from '../shared/octor-logo.component';
/** Módulo front/src/app/components/login/login.component.ts: reúne os contratos e o comportamento local da tela/serviço; chamadas externas seguem as interfaces importadas abaixo. */
/**
 * Dependência ({ Component, OnDestroy }): decoradores, injeção, signals e ciclo de vida dos componentes Angular.
 */
import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
/**
 * Dependência ({ CommonModule }): diretivas e apresentação compartilhada dos templates Angular.
 */
import { CommonModule } from '@angular/common';
/**
 * Dependência ({ FormsModule }): vínculo e validação dos formulários da interface.
 */
import { FormsModule, NgForm } from '@angular/forms';
/**
 * Dependência ({ Router, ActivatedRoute, RouterModule }): rotas, parâmetros e navegação entre as telas.
 */
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
/**
 * Dependência ({ Subscription }): composição dos fluxos assíncronos e conversão/observação das respostas HTTP.
 */
import { Subscription } from 'rxjs';
/**
 * Dependência ({ AuthService }): contratos e comportamento compartilhados de ../../services/auth.service.
 */
import { AuthService } from '../../services/auth.service';
/**
 * Dependência ({ GoogleSignInComponent }): contratos e comportamento compartilhados de ./google-sign-in.component.
 */
import { GoogleSignInComponent } from './google-sign-in.component';
import { TrainingConsentComponent } from '../shared/training-consent.component';
@Component({selector:'app-login',standalone:true,imports:[OctorLogoComponent,CommonModule,FormsModule,RouterModule,GoogleSignInComponent,TrainingConsentComponent],templateUrl:'./login.component.html',styleUrls:['./login.component.css']})
export class LoginComponent implements OnDestroy {
 username='';password='';usernameEdited=false;firstName='';email='';isRegistering=false;/* boolean: diferencia carga inicial, estado vazio e conteúdo já recebido. */ loading=false;errorMessage='';showPassword=false;
 consentVersion = '';
 infoMessage = '';
 @ViewChild('passwordInput') passwordInput?: ElementRef<HTMLInputElement>;
 updateEmail(value:string) {
  this.email=value;
  if(!this.usernameEdited) this.username=value.includes('@') ? this.suggestedUsername : '';
 }
 get suggestedUsername() { return this.email.split('@')[0].replace(/[^a-zA-Z0-9_+.\-]/g,'').slice(0,150); }
 get strength() {
  if(this.password.length<8) return 0;
  const varied = /[a-z]/.test(this.password) && /[A-Z0-9\W]/.test(this.password);
  return this.password.length>=12 && varied ? 3 : varied || this.password.length>=12 ? 2 : 1;
 }
 get registrationHint() {
  if(!this.firstName.trim() || !this.email.trim() || !this.password) return 'Preencha nome, e-mail e senha.';
  if(this.password.length<8) return 'Use pelo menos 8 caracteres na senha.';
  if(!this.consentVersion) return 'Aceite o termo para continuar.';
  return '';
 }
 private routeSubscription:Subscription;
 /**
  * Recebe as dependências e prepara o estado inicial da instância conforme o ciclo de injeção Angular.
  * @param auth — AuthService; contrato tipado na assinatura.
  * @param router — Router; roteador injetado para navegação.
  * @param route — ActivatedRoute; rota ativa com os parâmetros da tela.
  * @returns void/undefined; efeitos nas operações do corpo.
  */
 constructor(private auth:AuthService,private router:Router,public route:ActivatedRoute){
  this.routeSubscription=route.data.subscribe(data=>{this.isRegistering=data['register']===true;this.email='';this.errorMessage='';this.password='';this.username='';this.usernameEdited=false;this.showPassword=false;this.consentVersion='';this.infoMessage='';});
  if(!this.isRegistering){
   const reset=this.route.snapshot.queryParamMap.get('reset');
   const email=this.route.snapshot.queryParamMap.get('email');
   if(email){this.username=email;this.email=email;this.usernameEdited=true;}
   if(reset==='1'){this.infoMessage='Senha alterada. Entre com sua nova senha. Por segurança, encerramos seus outros acessos.';setTimeout(()=>this.passwordInput?.nativeElement.focus());}
  }
  if(auth.isAuthenticated())this.finish();
 }
 /**
  * Libera os recursos mantidos pelo componente ao sair da tela, conforme os timers, listeners e objetos registrados neste fluxo.
  * @returns void.
  */
 ngOnDestroy():void{this.routeSubscription.unsubscribe();}
 /**
  * Valida o formulário local e encaminha a operação de login/cadastro ao serviço.
  * @returns void.
  */
 onSubmit(form:NgForm):void{
  if(this.loading)return;
  this.errorMessage='';
  form.form.markAllAsTouched();
  const errors:string[]=[];
  if(!this.isRegistering && !this.username.trim())errors.push('Informe o usuário ou e-mail.');
  if(this.isRegistering && !this.firstName.trim())errors.push('Informe seu nome.');
  if(this.isRegistering && !this.email.trim())errors.push('Informe seu e-mail.');
  else if(this.isRegistering && form.controls['email']?.invalid)errors.push('Informe um e-mail válido.');
  if(!this.password)errors.push('Informe sua senha.');
  else if(this.isRegistering && this.password.length<8)errors.push('A senha precisa ter pelo menos 8 caracteres.');
  if(this.isRegistering && !this.consentVersion)errors.push('Leia e aceite o termo sobre dados do treinamento.');
  if(errors.length){this.errorMessage=errors.join(' ');return;}
  if(form.invalid){this.errorMessage='Revise os campos do formulário antes de continuar.';return;}
  this.loading=true;
  const operation=this.isRegistering?this.auth.register({username:this.usernameEdited ? this.username.trim() || undefined : undefined,first_name:this.firstName.trim(),email:this.email.trim(),password:this.password,consent_version:this.consentVersion}):this.auth.login({username:this.username.trim(),password:this.password});
  operation.subscribe({next:/* Aplica a resposta assíncrona ao estado desta operação no contexto do componente. | @returns void/undefined; efeitos nas operações do corpo. */ ()=>{this.loading=false;this.finish();},error:/* Trata a falha assíncrona e mantém a mensagem/estado funcional desta operação. | @param error — falha recebida da operação. | @returns void/undefined; efeitos nas operações do corpo. */ error=>{
   this.loading=false;
   const body=error.error;
   this.errorMessage=typeof body==='object' ? Object.values(body).flat().join(' ') : 'Não foi possível conectar. Tente novamente.';
   if(error.status===401)this.errorMessage='Usuário, e-mail ou senha incorretos.';
  }});
 }
 /**
  * Finaliza o estado ocupado da operação e apresenta o resultado conforme o chamador.
  * @returns void.
  */
 finish():void{
  const extension=this.route.snapshot.queryParamMap.get('extension');
  if(extension && /^[a-p]{32}$/.test(extension)){this.router.navigate(['/account'],{queryParams:{extension}});return;}
  const next=this.route.snapshot.queryParamMap.get('returnUrl');
  this.router.navigateByUrl(next?.startsWith('/')&&!next.startsWith('//')?next:'/guides');
 }
}
