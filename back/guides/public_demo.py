"""Guia demo público (P0-c): conteúdo fixo da "Loja Exemplo", somente leitura, sem banco e sem autenticação.

O endpoint nunca consulta guias reais nem aceita identificadores; não há como enumerar outros guias.
As imagens são estáticas do frontend (`/demo/passo-N.svg`) e o texto vem daqui, do backend.
"""
from django.conf import settings
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

DEMO_STEPS = [
    {
        'order': 1, 'title': 'Abra o menu Produtos',
        'text': 'No menu superior da Loja Exemplo, clique em "Produtos". O menu fica no topo da página e reúne as áreas de Produtos, Clientes e Relatórios.',
        'image': '/demo/passo-1.svg', 'image_alt': 'Tela inicial da Loja Exemplo com o menu superior e a opção Produtos destacada.',
    },
    {
        'order': 2, 'title': 'Clique em Novo produto',
        'text': 'Na lista de produtos, clique no botão "Novo produto". Ele abre o formulário de cadastro de um item.',
        'image': '/demo/passo-2.svg', 'image_alt': 'Lista de produtos da Loja Exemplo com o botão Novo produto destacado.',
    },
    {
        'order': 3, 'title': 'Dê um nome ao produto',
        'text': 'No campo "Nome do produto", digite "Café especial 500 g". Use um nome que ajude a identificar o item no dia a dia da loja.',
        'image': '/demo/passo-3.svg', 'image_alt': 'Formulário de cadastro com o campo Nome do produto preenchido com Café especial 500 g.',
    },
    {
        'order': 4, 'title': 'Escolha a categoria',
        'text': 'No campo "Categoria", selecione "Bebidas". As opções disponíveis são Bebidas, Alimentos e Limpeza.',
        'image': '/demo/passo-4.svg', 'image_alt': 'Formulário de cadastro com a categoria Bebidas selecionada.',
    },
    {
        'order': 5, 'title': 'Informe preço e quantidade',
        'text': 'Informe o preço de venda "39,90" e a quantidade inicial "20". O preço usa vírgula como separador decimal.',
        'image': '/demo/passo-5.svg', 'image_alt': 'Formulário com preço de venda 39,90 e quantidade inicial 20 preenchidos.',
    },
    {
        'order': 6, 'title': 'Salve e confira a confirmação',
        'text': 'Clique em "Salvar produto" e confira a mensagem "Produto cadastrado com sucesso". O novo item passa a aparecer na lista de produtos.',
        'image': '/demo/passo-6.svg', 'image_alt': 'Formulário salvo com a mensagem Produto cadastrado com sucesso em destaque.',
    },
]


def demo_payload():
    return {
        'slug': settings.PUBLIC_DEMO_GUIDE_SLUG,
        'title': 'Como cadastrar um produto',
        'summary': 'Aprenda a cadastrar um produto na Loja Exemplo em 6 passos: abra o menu Produtos, preencha o formulário e confirme o salvamento.',
        'estimated_minutes': 2,
        'read_only': True,
        'sample_data': True,
        'steps': DEMO_STEPS,
        'plan': {
            'name': 'Free',
            'max_guides': settings.FREE_PLAN_MAX_GUIDES,
            'daily_ai_tokens': settings.FREE_PLAN_DAILY_AI_TOKENS,
            'price': 'Grátis',
            'billing': False,
        },
    }


class PublicDemoView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'public_demo'

    def get(self, request):
        response = Response(demo_payload(), headers={'Cache-Control': 'public, max-age=300'})
        return response

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        response['X-Content-Type-Options'] = 'nosniff'
        return response


class PublicPlanView(APIView):
    """Limites públicos do plano Free, usados na landing para não prometer valores diferentes do servidor."""

    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'public_demo'

    def get(self, request):
        return Response({
            'name': 'Free',
            'max_guides': settings.FREE_PLAN_MAX_GUIDES,
            'daily_ai_tokens': settings.FREE_PLAN_DAILY_AI_TOKENS,
            'price': 'Grátis',
            'billing': False,
        }, headers={'Cache-Control': 'public, max-age=300'})
