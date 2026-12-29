import { expect, test } from '@playwright/test';

test('landing and demo are reachable without signing in', async ({ page }) => {
  await page.route('**/api/public/demo/', route => route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({
    slug:'como-cadastrar-um-produto', title:'Como cadastrar um produto', read_only:true, sample_data:true,
    plan:{name:'Free',max_guides:3,daily_ai_tokens:200000,price:'Grátis',billing:false},
    steps:[{order:1,title:'Abrir produtos',text:'Acesse Produtos.',image:'/demo/step-1.svg',image_alt:'Tela de produtos'}],
  })}));
  await page.goto('/');
  await expect(page.locator('body')).toContainText(/OCTOR/i);
  await page.goto('/demo');
  await expect(page.locator('body')).toContainText('Como cadastrar um produto');
  await expect(page.locator('body')).toContainText(/Passo 1 de 1/);
  await expect(page.getByRole('button', { name: 'Concluir' })).toBeVisible();
});
