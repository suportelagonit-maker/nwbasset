<?php

namespace App\Domain\Administration\Services;

use App\Domain\Administration\Models\Permissao;
use App\Domain\Organization\Models\Empresa;
use Illuminate\Support\Collection;

class PermissionCatalogService
{
    public function definitions(): array
    {
        return [
            ['grupo' => 'Empresas', 'codigo' => 'empresas.visualizar', 'nome' => 'Visualizar empresas', 'descricao' => 'Permite consultar empresas.'],
            ['grupo' => 'Empresas', 'codigo' => 'empresas.criar', 'nome' => 'Criar empresas', 'descricao' => 'Permite cadastrar empresas.'],
            ['grupo' => 'Empresas', 'codigo' => 'empresas.atualizar', 'nome' => 'Atualizar empresas', 'descricao' => 'Permite atualizar empresas.'],
            ['grupo' => 'Empresas', 'codigo' => 'empresas.excluir', 'nome' => 'Excluir empresas', 'descricao' => 'Permite inativar empresas.'],
            ['grupo' => 'Filiais', 'codigo' => 'filiais.visualizar', 'nome' => 'Visualizar filiais', 'descricao' => 'Permite consultar filiais.'],
            ['grupo' => 'Filiais', 'codigo' => 'filiais.criar', 'nome' => 'Criar filiais', 'descricao' => 'Permite cadastrar filiais.'],
            ['grupo' => 'Filiais', 'codigo' => 'filiais.atualizar', 'nome' => 'Atualizar filiais', 'descricao' => 'Permite atualizar filiais.'],
            ['grupo' => 'Filiais', 'codigo' => 'filiais.excluir', 'nome' => 'Excluir filiais', 'descricao' => 'Permite inativar filiais.'],
            ['grupo' => 'Painel', 'codigo' => 'dashboard.visualizar', 'nome' => 'Visualizar painel', 'descricao' => 'Permite consultar painel de controle.'],
            ['grupo' => 'Bens e cadastros', 'codigo' => 'bens.visualizar', 'nome' => 'Visualizar bens e cadastros', 'descricao' => 'Permite consultar bens, etiquetas, locais, departamentos, unidades e responsáveis.'],
            ['grupo' => 'Bens e cadastros', 'codigo' => 'bens.criar', 'nome' => 'Criar bens e cadastros', 'descricao' => 'Permite cadastrar em bens, etiquetas, locais, departamentos, unidades e responsáveis.'],
            ['grupo' => 'Bens e cadastros', 'codigo' => 'bens.atualizar', 'nome' => 'Atualizar bens e cadastros', 'descricao' => 'Permite alterar bens, etiquetas, locais, departamentos, unidades e responsáveis.'],
            ['grupo' => 'Bens e cadastros', 'codigo' => 'bens.excluir', 'nome' => 'Excluir bens e cadastros', 'descricao' => 'Permite excluir em bens, etiquetas, locais, departamentos, unidades e responsáveis.'],
            ['grupo' => 'Movimentações', 'codigo' => 'movimentacoes.visualizar', 'nome' => 'Visualizar movimentações', 'descricao' => 'Permite consultar transferências, baixas e histórico de localização.'],
            ['grupo' => 'Movimentações', 'codigo' => 'movimentacoes.criar', 'nome' => 'Criar movimentações', 'descricao' => 'Permite cadastrar em transferências, baixas e histórico de localização.'],
            ['grupo' => 'Movimentações', 'codigo' => 'movimentacoes.atualizar', 'nome' => 'Atualizar movimentações', 'descricao' => 'Permite alterar transferências, baixas e histórico de localização.'],
            ['grupo' => 'Movimentações', 'codigo' => 'movimentacoes.excluir', 'nome' => 'Excluir movimentações', 'descricao' => 'Permite excluir em transferências, baixas e histórico de localização.'],
            ['grupo' => 'Inventários', 'codigo' => 'inventarios.visualizar', 'nome' => 'Visualizar inventários', 'descricao' => 'Permite consultar inventários, contagem, conciliações e divergências.'],
            ['grupo' => 'Inventários', 'codigo' => 'inventarios.criar', 'nome' => 'Criar inventários', 'descricao' => 'Permite cadastrar em inventários, contagem, conciliações e divergências.'],
            ['grupo' => 'Inventários', 'codigo' => 'inventarios.atualizar', 'nome' => 'Atualizar inventários', 'descricao' => 'Permite alterar inventários, contagem, conciliações e divergências.'],
            ['grupo' => 'Inventários', 'codigo' => 'inventarios.excluir', 'nome' => 'Excluir inventários', 'descricao' => 'Permite excluir em inventários, contagem, conciliações e divergências.'],
            ['grupo' => 'Depreciação', 'codigo' => 'depreciacoes.visualizar', 'nome' => 'Visualizar depreciação', 'descricao' => 'Permite consultar regras, apuração e fechamento da depreciação.'],
            ['grupo' => 'Depreciação', 'codigo' => 'depreciacoes.criar', 'nome' => 'Criar depreciação', 'descricao' => 'Permite cadastrar em regras, apuração e fechamento da depreciação.'],
            ['grupo' => 'Depreciação', 'codigo' => 'depreciacoes.atualizar', 'nome' => 'Atualizar depreciação', 'descricao' => 'Permite alterar regras, apuração e fechamento da depreciação.'],
            ['grupo' => 'Depreciação', 'codigo' => 'depreciacoes.excluir', 'nome' => 'Excluir depreciação', 'descricao' => 'Permite excluir em regras, apuração e fechamento da depreciação.'],
            ['grupo' => 'Relatórios', 'codigo' => 'relatorios.visualizar', 'nome' => 'Visualizar relatórios', 'descricao' => 'Permite consultar relatórios e exportações.'],
            ['grupo' => 'Usuários', 'codigo' => 'usuarios.visualizar', 'nome' => 'Visualizar usuários', 'descricao' => 'Permite consultar usuários.'],
            ['grupo' => 'Usuários', 'codigo' => 'usuarios.criar', 'nome' => 'Criar usuários', 'descricao' => 'Permite cadastrar usuários.'],
            ['grupo' => 'Usuários', 'codigo' => 'usuarios.atualizar', 'nome' => 'Atualizar usuários', 'descricao' => 'Permite atualizar usuários.'],
            ['grupo' => 'Usuários', 'codigo' => 'usuarios.excluir', 'nome' => 'Excluir usuários', 'descricao' => 'Permite inativar usuários.'],
            ['grupo' => 'Perfis', 'codigo' => 'perfis.visualizar', 'nome' => 'Visualizar perfis', 'descricao' => 'Permite consultar perfis.'],
            ['grupo' => 'Perfis', 'codigo' => 'perfis.criar', 'nome' => 'Criar perfis', 'descricao' => 'Permite cadastrar perfis.'],
            ['grupo' => 'Perfis', 'codigo' => 'perfis.atualizar', 'nome' => 'Atualizar perfis', 'descricao' => 'Permite atualizar perfis.'],
            ['grupo' => 'Perfis', 'codigo' => 'perfis.excluir', 'nome' => 'Excluir perfis', 'descricao' => 'Permite inativar perfis.'],
            ['grupo' => 'Permissões', 'codigo' => 'permissoes.visualizar', 'nome' => 'Visualizar permissões', 'descricao' => 'Permite consultar permissões.'],
            ['grupo' => 'Permissões', 'codigo' => 'permissoes.criar', 'nome' => 'Criar permissões', 'descricao' => 'Permite cadastrar permissões.'],
            ['grupo' => 'Permissões', 'codigo' => 'permissoes.atualizar', 'nome' => 'Atualizar permissões', 'descricao' => 'Permite atualizar permissões.'],
            ['grupo' => 'Permissões', 'codigo' => 'permissoes.excluir', 'nome' => 'Excluir permissões', 'descricao' => 'Permite inativar permissões.'],
            ['grupo' => 'Auditoria', 'codigo' => 'auditoria.visualizar', 'nome' => 'Visualizar auditoria', 'descricao' => 'Permite consultar auditoria.'],
            ['grupo' => 'Administração', 'codigo' => 'administracao.total', 'nome' => 'Administração total', 'descricao' => 'Permite administrar todos os cadastros da empresa.'],
        ];
    }

    public function createForEmpresa(Empresa $empresa): Collection
    {
        return collect($this->definitions())->map(function (array $item): Permissao {
            return Permissao::query()->updateOrCreate(
                [
                    'chave' => $item['codigo'],
                ],
                [
                    'nome' => $item['nome'],
                ],
            );
        });
    }
}
