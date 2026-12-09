import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CollectionPointsPage from './page';

// Mock window.confirm to return true in tests
global.confirm = jest.fn(() => true);
jest.mock('@/components/DialogProvider', () => ({
  useDialog: () => ({
    confirm: jest.fn().mockResolvedValue(true),
    prompt: jest.fn().mockResolvedValue(null),
    alert: jest.fn(),
  }),
}));

const invalidateMock = jest.fn();
const mockMutationOptions: Array<any> = [];
const mockMutateFns: Array<jest.Mock> = [];

jest.mock('@tanstack/react-query', () => ({
  useQuery: jest.fn(({ queryKey }: { queryKey: string[] }) => {
    // Default mock for ADMIN/COLLECTOR roles
    if (queryKey[0] === 'collectionPoints' && (!queryKey[1] || queryKey[1] !== 'my')) {
      return {
        data: {
          data: [{
            id: 'point-1',
            name: 'Posto Central',
            description: 'Ponto principal',
            address: 'Rua A, 100',
            city: 'João Pessoa',
            state: 'PB',
            status: 'ACTIVE',
            capacityLiters: 1000,
            currentVolumeLiters: 750,
            fillPercentage: 75,
            collectorName: 'João',
          }],
        },
        isLoading: false,
      };
    }
    // Mock for establishment - default with data
    if (queryKey[0] === 'collectionPoints' && queryKey[1] === 'my') {
      return {
        data: {
          data: [{
            id: 'point-1',
            name: 'Meu Posto',
            description: 'Meu ponto',
            address: 'Rua B, 200',
            city: 'São Paulo',
            state: 'SP',
            status: 'ACTIVE',
            capacityLiters: 500,
            currentVolumeLiters: 250,
            fillPercentage: 50,
            collectorName: null,
          }],
        },
        isLoading: false,
      };
    }
    return { data: { data: [] }, isLoading: false };
  }),
  useMutation: (options: any) => {
    mockMutationOptions.push(options);
    const mutate = jest.fn();
    mockMutateFns.push(mutate);
    return { mutate, isPending: false };
  },
  useQueryClient: () => ({ invalidateQueries: invalidateMock }),
}));

jest.mock('@/lib/api', () => ({
  collectionPointsApi: {
    getAllList: jest.fn(),
    getMyPointsList: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    inactivate: jest.fn(),
    activate: jest.fn(),
  },
}));

jest.mock('react-hot-toast', () => ({
  success: jest.fn(),
  error: jest.fn(),
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: any) =>
    React.createElement('a', { href, ...props }, children),
}));

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: () => () => null,
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    prefetch: jest.fn(),
    back: jest.fn(),
    refresh: jest.fn(),
  }),
  usePathname: () => '/collection-points',
  useSearchParams: () => new URLSearchParams(),
}));

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: jest.fn(),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

const { useAuth } = require('@/contexts/AuthContext');

const mockEstablishmentUser = {
  id: 'user-1',
  name: 'Estabelecimento Teste',
  email: 'estab@test.com',
  role: 'ESTABLISHMENT',
  isActive: true,
};

const mockCollectorUser = {
  id: 'user-2',
  name: 'Coletor Teste',
  email: 'collector@test.com',
  role: 'COLLECTOR',
  isActive: true,
};

const mockAdminUser = {
  id: 'user-3',
  name: 'Admin Teste',
  email: 'admin@test.com',
  role: 'ADMIN',
  isActive: true,
};

describe('CollectionPointsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMutationOptions.length = 0;
    mockMutateFns.length = 0;
  });

  describe('for ADMIN/COLLECTOR roles', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({ user: mockCollectorUser });
    });

    it('renders points and filters by search text', () => {
      const { container } = render(<CollectionPointsPage />);

      expect(screen.getByText('Pontos de Coleta')).toBeInTheDocument();
      expect(screen.getByText('Posto Central')).toBeInTheDocument();
      expect(container.querySelector('table')).not.toBeInTheDocument();
      expect(screen.getByText('Volume atual')).toBeInTheDocument();

      fireEvent.change(
        screen.getByPlaceholderText('Buscar por nome, cidade, endereço...'),
        { target: { value: 'inexistente' } },
      );

      expect(screen.getByText('Nenhum ponto de coleta encontrado')).toBeInTheDocument();
    });

    it('filters by status', () => {
      render(<CollectionPointsPage />);

      fireEvent.change(screen.getByRole('combobox'), { target: { value: 'FULL' } });

      expect(screen.getByText('Nenhum ponto de coleta encontrado')).toBeInTheDocument();
    });

    it('does not show Novo Ponto button for collector', () => {
      render(<CollectionPointsPage />);

      expect(screen.queryByText('Novo Ponto')).not.toBeInTheDocument();
      expect(screen.queryByText('Novo Ponto de Coleta')).not.toBeInTheDocument();
    });

    it('shows delete button for admin', () => {
      // Switch to admin user
      useAuth.mockReturnValue({ user: mockAdminUser });
      render(<CollectionPointsPage />);

      expect(screen.getByRole('button', { name: 'Excluir' })).toBeInTheDocument();
    });

    it('does not show delete button for collector', () => {
      // Collector user (default for this describe block)
      render(<CollectionPointsPage />);

      expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();
    });
  });

  describe('for ADMIN role', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({ user: mockAdminUser });
    });

    it('does not show or open the create point modal', () => {
      render(<CollectionPointsPage />);

      expect(screen.queryByText('Novo Ponto')).not.toBeInTheDocument();
      expect(screen.queryByText('Novo Ponto de Coleta')).not.toBeInTheDocument();
    });
  });

  describe('for ESTABLISHMENT role', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({ user: mockEstablishmentUser });
    });

    it('renders "Gerencie seus pontos" subtitle for establishment', () => {
      render(<CollectionPointsPage />);

      expect(screen.getByText('Gerencie seus pontos de coleta de óleo')).toBeInTheDocument();
    });

    it('shows only own collection points', () => {
      const { container } = render(<CollectionPointsPage />);

      expect(screen.getByText('Meu Posto')).toBeInTheDocument();
      expect(screen.getByText(/São Paulo\/SP/)).toBeInTheDocument();
      expect(container.querySelector('table')).not.toBeInTheDocument();
    });

    it('shows "Nenhum ponto" message when no points exist for establishment', () => {
      // Override mock for empty data
      require('@tanstack/react-query').useQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
        if (queryKey[0] === 'collectionPoints' && queryKey[1] === 'my') {
          return { data: { data: [] }, isLoading: false };
        }
        return { data: { data: [] }, isLoading: false };
      });

      render(<CollectionPointsPage />);

      expect(screen.getByText('Você ainda não possui pontos de coleta cadastrados')).toBeInTheDocument();
      expect(screen.getByText('Cadastre seu primeiro ponto de coleta para começar a agendar coletas.')).toBeInTheDocument();
    });

    it('enables "Novo Ponto" button for establishment', () => {
      render(<CollectionPointsPage />);

      const newPointButton = screen.getByText('Novo Ponto');
      expect(newPointButton).not.toBeDisabled();
    });

    it('opens the create point modal for establishment', () => {
      render(<CollectionPointsPage />);

      fireEvent.click(screen.getByText('Novo Ponto'));

      expect(screen.getByText('Novo Ponto de Coleta')).toBeInTheDocument();
    });

    it('submits a valid new collection point with schedule and oil types', async () => {
      render(<CollectionPointsPage />);
      fireEvent.click(screen.getByText('Novo Ponto'));

      fireEvent.change(screen.getByPlaceholderText('Nome do ponto de coleta'), {
        target: { value: 'Ponto Novo' },
      });
      fireEvent.change(screen.getByPlaceholderText('Rua, número, complemento'), {
        target: { value: 'Rua Nova, 200' },
      });
      fireEvent.change(screen.getByPlaceholderText('Bairro'), {
        target: { value: 'Centro' },
      });
      fireEvent.change(screen.getByPlaceholderText('Cidade'), {
        target: { value: 'João Pessoa' },
      });
      fireEvent.change(screen.getByPlaceholderText('UF'), {
        target: { value: 'pb' },
      });
      fireEvent.change(screen.getByPlaceholderText('00000-000'), {
        target: { value: '58000-000' },
      });
      fireEvent.change(screen.getByPlaceholderText('1000'), {
        target: { value: '1000' },
      });
      fireEvent.change(screen.getByPlaceholderText('Nome do responsável'), {
        target: { value: 'Maria Silva' },
      });
      fireEvent.change(screen.getByPlaceholderText('(00) 00000-0000'), {
        target: { value: '83999999999' },
      });

      fireEvent.click(screen.getByRole('button', { name: 'Criar' }));

      await waitFor(() => {
        const createMutationIndex = mockMutateFns.length - 5;
        expect(mockMutateFns[createMutationIndex]).toHaveBeenCalledWith(expect.objectContaining({
          name: 'Ponto Novo',
          neighborhood: 'Centro',
          state: 'PB',
          zipCode: '58000-000',
          capacityLiters: 1000,
          contactName: 'Maria Silva',
          contactPhone: '83999999999',
          operatingHours: expect.stringContaining('"segunda":"08:00-18:00"'),
          acceptedOilTypes: '["vegetal"]',
        }));
      });
    });

    it('shows validation errors when required fields are missing', async () => {
      render(<CollectionPointsPage />);
      fireEvent.click(screen.getByText('Novo Ponto'));
      fireEvent.click(screen.getByRole('button', { name: 'Criar' }));

      expect(await screen.findByText('Nome deve ter pelo menos 2 caracteres')).toBeInTheDocument();
      expect(screen.getByText('Bairro é obrigatório')).toBeInTheDocument();
      expect(screen.getByText('Nome do contato é obrigatório')).toBeInTheDocument();
      expect(screen.getByText('Telefone do contato é obrigatório')).toBeInTheDocument();
    });

    it('shows validation errors when no schedule or oil type is selected', async () => {
      render(<CollectionPointsPage />);
      fireEvent.click(screen.getByText('Novo Ponto'));

      ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira'].forEach((day) => {
        fireEvent.click(screen.getByRole('checkbox', { name: day }));
      });
      fireEvent.click(screen.getByRole('button', { name: /Óleo Vegetal/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Criar' }));

      expect(await screen.findByText('Pelo menos um dia de funcionamento deve ser selecionado')).toBeInTheDocument();
      expect(screen.getByText('Pelo menos um tipo de óleo deve ser selecionado')).toBeInTheDocument();
    });

    it('opens map confirmation when geocoding returns an approximate location', () => {
      render(<CollectionPointsPage />);
      const payload = {
        name: 'Novo Ponto',
        address: 'Rua Nova, 200',
        city: 'João Pessoa',
        state: 'PB',
      };

      act(() => {
        mockMutationOptions[0].onError({
          response: {
            data: {
              errorCode: 'LOCATION_CONFIRMATION_REQUIRED',
              latitude: -7.1,
              longitude: -34.8,
              granularity: 'APPROXIMATE',
              formattedAddress: 'Rua Nova, João Pessoa',
            },
          },
        }, payload);
      });

      expect(screen.getByText('Confirme a localização do ponto')).toBeInTheDocument();

      // After the error handler runs, the component re-renders with new mutations.
      // The create mutation in the new render is at index (mockMutateFns.length - 5)
      // since 5 mutations are created per render.
      const createMutationIndexInNewRender = mockMutateFns.length - 5;

      fireEvent.click(screen.getByText('Confirmar localização e salvar'));

      // The create mutation should have been called again with confirmed location
      expect(mockMutateFns[createMutationIndexInNewRender]).toHaveBeenCalledWith({
        ...payload,
        latitude: -7.1,
        longitude: -34.8,
        locationConfirmed: true,
      });
    });

    it('does not show delete button for establishment', () => {
      render(<CollectionPointsPage />);

      expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();
    });

    it('shows edit button disabled for PENDING_APPROVAL status', () => {
      // Override mock for pending approval point
      require('@tanstack/react-query').useQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
        if (queryKey[0] === 'collectionPoints' && queryKey[1] === 'my') {
          return {
            data: {
              data: [{
                id: 'point-1',
                name: 'Ponto Pendente',
                address: 'Rua C, 300',
                city: 'Rio de Janeiro',
                state: 'RJ',
                status: 'PENDING_APPROVAL',
                capacityLiters: 500,
                currentVolumeLiters: 0,
                fillPercentage: 0,
                collectorName: null,
              }],
            },
            isLoading: false,
          };
        }
        return { data: { data: [] }, isLoading: false };
      });

      render(<CollectionPointsPage />);

      // Should show disabled edit button
      const editButton = screen.getByTitle('Aguardando aprovação');
      expect(editButton).toBeDisabled();
    });

    it('shows "Inativar" button for ACTIVE points', () => {
      // Override mock for ACTIVE point
      require('@tanstack/react-query').useQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
        if (queryKey[0] === 'collectionPoints' && queryKey[1] === 'my') {
          return {
            data: {
              data: [{
                id: 'point-1',
                name: 'Ponto Ativo',
                address: 'Rua D, 400',
                city: 'Belo Horizonte',
                state: 'MG',
                status: 'ACTIVE',
                capacityLiters: 500,
                currentVolumeLiters: 100,
                fillPercentage: 20,
                collectorName: null,
              }],
            },
            isLoading: false,
          };
        }
        return { data: { data: [] }, isLoading: false };
      });

      render(<CollectionPointsPage />);

      // Should show Inativar button
      const inactivateButton = screen.getByRole('button', { name: 'Inativar' });
      expect(inactivateButton).toBeInTheDocument();
      expect(inactivateButton).not.toBeDisabled();
    });

    it('shows "Reativar" button for INACTIVE points', () => {
      // Override mock for INACTIVE point
      require('@tanstack/react-query').useQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
        if (queryKey[0] === 'collectionPoints' && queryKey[1] === 'my') {
          return {
            data: {
              data: [{
                id: 'point-1',
                name: 'Ponto Inativo',
                address: 'Rua E, 500',
                city: 'Curitiba',
                state: 'PR',
                status: 'INACTIVE',
                capacityLiters: 500,
                currentVolumeLiters: 0,
                fillPercentage: 0,
                collectorName: null,
              }],
            },
            isLoading: false,
          };
        }
        return { data: { data: [] }, isLoading: false };
      });

      render(<CollectionPointsPage />);

      // Should show Reativar button
      const activateButton = screen.getByRole('button', { name: 'Reativar' });
      expect(activateButton).toBeInTheDocument();
      expect(activateButton).not.toBeDisabled();
    });

    it('does not show "Excluir" button for establishment', () => {
      render(<CollectionPointsPage />);

      // Establishment should not see delete button
      expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();
    });

    it('calls inactivate API when Inativar button is clicked', async () => {
      // Override mock for ACTIVE point
      require('@tanstack/react-query').useQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
        if (queryKey[0] === 'collectionPoints' && queryKey[1] === 'my') {
          return {
            data: {
              data: [{
                id: 'point-1',
                name: 'Ponto Ativo',
                address: 'Rua D, 400',
                city: 'Belo Horizonte',
                state: 'MG',
                status: 'ACTIVE',
                capacityLiters: 500,
                currentVolumeLiters: 100,
                fillPercentage: 20,
                collectorName: null,
              }],
            },
            isLoading: false,
          };
        }
        return { data: { data: [] }, isLoading: false };
      });

      render(<CollectionPointsPage />);

      // The inactivate mutation is the 4th one created in this render (index = mockMutateFns.length - 2)
      // create=0, update=1, delete=2, inactivate=3, activate=4 (relative to this render)
      // Since 5 mutations per render, the indices in mockMutateFns are:
      // length-5, length-4, length-3, length-2, length-1
      const inactivateMutationIndex = mockMutateFns.length - 2;

      // Find the Inativar button and click it (confirm returns true in test env)
      const inactivateButton = screen.getByRole('button', { name: 'Inativar' });
      await act(async () => {
        fireEvent.click(inactivateButton);
      });

      expect(mockMutateFns[inactivateMutationIndex]).toHaveBeenCalledWith('point-1');
    });

    it('calls activate API when Reativar button is clicked', async () => {
      // Override mock for INACTIVE point
      require('@tanstack/react-query').useQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
        if (queryKey[0] === 'collectionPoints' && queryKey[1] === 'my') {
          return {
            data: {
              data: [{
                id: 'point-1',
                name: 'Ponto Inativo',
                address: 'Rua E, 500',
                city: 'Curitiba',
                state: 'PR',
                status: 'INACTIVE',
                capacityLiters: 500,
                currentVolumeLiters: 0,
                fillPercentage: 0,
                collectorName: null,
              }],
            },
            isLoading: false,
          };
        }
        return { data: { data: [] }, isLoading: false };
      });

      render(<CollectionPointsPage />);

      // The activate mutation is the 5th one created in this render (index = mockMutateFns.length - 1)
      const activateMutationIndex = mockMutateFns.length - 1;

      // Find the Reativar button and click it (confirm returns true in test env)
      const activateButton = screen.getByRole('button', { name: 'Reativar' });
      await act(async () => {
        fireEvent.click(activateButton);
      });

      expect(mockMutateFns[activateMutationIndex]).toHaveBeenCalledWith('point-1');
    });
  });
});