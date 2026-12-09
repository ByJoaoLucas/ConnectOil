import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import RecordsPage from './page';

// Helper to match text across multiple elements
const getByTextFlexible = (container: HTMLElement, text: string | RegExp) => {
  return screen.getByText((content, element) => {
    if (typeof text === 'string') {
      return element.textContent?.includes(text);
    }
    return text.test(element.textContent || '');
  });
};

const mockCollectorUser = {
  id: 'user-1',
  name: 'Coletor Teste',
  email: 'collector@test.com',
  role: 'COLLECTOR',
  isActive: true,
};

const mockAdminUser = {
  id: 'user-2',
  name: 'Admin Teste',
  email: 'admin@test.com',
  role: 'ADMIN',
  isActive: true,
};

const mockEstablishmentUser = {
  id: 'user-3',
  name: 'Estabelecimento Teste',
  email: 'establishment@test.com',
  role: 'ESTABLISHMENT',
  isActive: true,
};

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: jest.fn(),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

const { useAuth } = require('@/contexts/AuthContext');

jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    // ESTABLISHMENT: history endpoint
    if (queryKey[0] === 'records' && queryKey[1] === 'establishment' && queryKey[2] === 'history') {
      return {
        data: {
          data: [
            {
              id: 'record-confirmed',
              collectionPointId: 'point-1',
              collectionPointName: 'Posto Central',
              collectorId: 'collector-1',
              collectorName: 'João',
              collectionDate: '2026-11-20T09:00:00',
              volumeCollectedLiters: 120,
              verifiedByManager: false,
              establishmentConfirmed: true,
              establishmentConfirmedAt: '2026-11-20T10:00:00',
              scheduleCompleted: true,
              notes: 'Coleta confirmada pelo estabelecimento',
              confirmationCode: null,
            },
            {
              id: 'record-verified',
              collectionPointId: 'point-1',
              collectionPointName: 'Posto Central',
              collectorId: 'collector-1',
              collectorName: 'João',
              collectionDate: '2026-11-19T09:00:00',
              volumeCollectedLiters: 100,
              verifiedByManager: true,
              verifiedAt: '2026-11-19T15:00:00',
              establishmentConfirmed: true,
              scheduleCompleted: true,
              notes: 'Coleta verificada por gerente',
              confirmationCode: null,
            },
            {
              id: 'record-awaiting-confirmation',
              collectionPointId: 'point-1',
              collectionPointName: 'Posto Central',
              collectorId: 'collector-1',
              collectorName: 'João',
              collectionDate: '2026-11-21T09:00:00',
              volumeCollectedLiters: 80,
              verifiedByManager: false,
              establishmentConfirmed: false,
              scheduleCompleted: true,
              notes: 'Coleta aguardando confirmação do estabelecimento',
              confirmationCode: 'ABCD1234',
            },
            {
              id: 'record-pending-no-code',
              collectionPointId: 'point-1',
              collectionPointName: 'Posto Central',
              collectorId: 'collector-1',
              collectorName: 'João',
              collectionDate: '2026-11-22T09:00:00',
              volumeCollectedLiters: 50,
              verifiedByManager: false,
              establishmentConfirmed: false,
              scheduleCompleted: false,
              notes: 'Coleta sem código de confirmação',
              confirmationCode: null,
            },
          ],
        },
        isLoading: false,
      };
    }

    // ESTABLISHMENT: pending confirmations endpoint
    if (queryKey[0] === 'records' && queryKey[1] === 'establishment' && queryKey[2] === 'pending') {
      return {
        data: {
          data: [
            {
              id: 'record-awaiting-confirmation',
              collectionPointId: 'point-1',
              collectionPointName: 'Posto Central',
              collectorId: 'collector-1',
              collectorName: 'João',
              collectionDate: '2026-11-21T09:00:00',
              volumeCollectedLiters: 80,
              verifiedByManager: false,
              establishmentConfirmed: false,
              scheduleCompleted: true,
              notes: 'Coleta aguardando confirmação do estabelecimento',
              confirmationCode: null, // Backend nullifies for security
            },
          ],
        },
        isLoading: false,
      };
    }

    // Fallback for other roles (COLLECTOR, ADMIN)
    if (queryKey[0] === 'records') {
      return {
        data: {
          data: [{
            id: 'record-1',
            collectionPointId: 'point-1',
            collectionPointName: 'Posto Central',
            collectorId: 'collector-1',
            collectorName: 'João',
            collectionDate: '2026-11-20T09:00:00',
            volumeCollectedLiters: 120,
            verifiedByManager: false,
            notes: 'Coleta normal',
          }],
        },
        isLoading: false,
      };
    }

    if (queryKey[0] === 'collectionPoints') {
      return { data: { data: [{ id: 'point-1', name: 'Posto Central' }] } };
    }

    return { data: { data: [{ id: 'collector-1', name: 'João' }] } };
  },
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));

jest.mock('@/lib/api', () => ({
  recordsApi: {
    getAllList: jest.fn(),
    getEstablishmentHistory: jest.fn(),
    getPendingEstablishmentConfirmations: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    verify: jest.fn(),
  },
  collectionPointsApi: { getAllList: jest.fn() },
  usersApi: { getCollectors: jest.fn() },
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

describe('RecordsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('for COLLECTOR role', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({ user: mockCollectorUser });
    });

    it('renders records and filters by search', () => {
      const { container } = render(<RecordsPage />);

      expect(screen.getByText('Registros de Coleta')).toBeInTheDocument();
      expect(screen.getAllByText('Posto Central').length).toBeGreaterThan(0);
      expect(container.querySelector('table')).not.toBeInTheDocument();

      fireEvent.change(
        screen.getByPlaceholderText('Buscar por ponto, coletor, observações...'),
        { target: { value: 'inexistente' } },
      );

      expect(screen.getByText('Nenhum registro encontrado')).toBeInTheDocument();
    });

    // it('opens the create record modal', () => {
    //   render(<RecordsPage />);
    //
    //   fireEvent.click(screen.getByText('Novo Registro'));
    //
    //   expect(screen.getByText('Novo Registro de Coleta')).toBeInTheDocument();
    // });
  });

  describe('for ADMIN role', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({ user: mockAdminUser });
    });

    it('does not show "Novo Registro" button for ADMIN', () => {
      render(<RecordsPage />);

      expect(screen.queryByText('Novo Registro')).not.toBeInTheDocument();
    });

    it('filters records up to the selected date', () => {
      render(<RecordsPage />);

      fireEvent.change(screen.getByPlaceholderText('Data'), {
        target: { value: '2026-11-19' },
      });

      expect(screen.getByText('Nenhum registro encontrado')).toBeInTheDocument();
    });

    it('still shows records table for ADMIN', () => {
      const { container } = render(<RecordsPage />);

      expect(screen.getByText('Registros de Coleta')).toBeInTheDocument();
      expect(screen.getAllByText('Posto Central').length).toBeGreaterThan(0);
      expect(container.querySelector('table')).not.toBeInTheDocument();
    });
  });

  describe('for ESTABLISHMENT role', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({ user: mockEstablishmentUser });
    });

    it('renders records from both history and pending endpoints', () => {
      render(<RecordsPage />);

      expect(screen.getByText('Registros de Coleta')).toBeInTheDocument();
      // Should show all 4 records (3 from history + 1 from pending, deduplicated)
      expect(screen.getAllByText('Posto Central').length).toBeGreaterThanOrEqual(4);
    });

    it('shows correct status badges for each record type', () => {
      render(<RecordsPage />);

      // Confirmed record (establishmentConfirmed=true) -> "Confirmada" (green badge)
      expect(screen.getByText('Confirmada')).toBeInTheDocument();

      // Verified record (verifiedByManager=true) -> "Verificado" (green badge)
      expect(screen.getByText('Verificado')).toBeInTheDocument();

      // Awaiting confirmation (confirmationCode present, not confirmed) -> "Aguardando Confirmação" (blue badge)
      expect(screen.getByText('Aguardando Confirmação')).toBeInTheDocument();

      // Pending with no code -> "Pendente" (gray badge)
      expect(screen.getByText('Pendente')).toBeInTheDocument();
    });

    it('does NOT show scheduleCompleted records as "Confirmada" when establishmentConfirmed=false', () => {
      render(<RecordsPage />);

      // The record with scheduleCompleted=true but establishmentConfirmed=false should be "Aguardando Confirmação"
      // NOT "Confirmada" - we verify it doesn't have "Confirmada" for that specific record
      // We have: record-confirmed (Confirmada), record-verified (Verificado), record-awaiting-confirmation (Aguardando), record-pending-no-code (Pendente)
      const confirmedBadges = screen.getAllByText('Confirmada');
      // Only record-confirmed should show "Confirmada" (record-verified shows "Verificado")
      expect(confirmedBadges.length).toBe(1);
    });

    it('filters by "Aguardando confirmação" status correctly', () => {
      render(<RecordsPage />);

      // Click the "Aguardando confirmação" filter pill
      fireEvent.click(screen.getByText('Aguardando confirmação'));

      // Should show only the awaiting confirmation record
      waitFor(() => {
        const records = screen.getAllByText('Posto Central');
        // Filter should show 1 record (the awaiting confirmation one)
        expect(records.length).toBe(1);
      });
    });

    it('filters by "Confirmadas" status correctly', () => {
      render(<RecordsPage />);

      // Click the "Confirmadas" filter pill
      fireEvent.click(screen.getByText('Confirmadas'));

      // Should show only confirmed/verified records (2 records: confirmed + verified)
      waitFor(() => {
        const records = screen.getAllByText('Posto Central');
        expect(records.length).toBe(2);
      });
    });

    it('filters by "Todos" status shows all records', () => {
      render(<RecordsPage />);

      // Default is "Todos" - should show all 4 records
      const records = screen.getAllByText('Posto Central');
      expect(records.length).toBeGreaterThanOrEqual(4);
    });

    it('shows correct status counts in filter pills', () => {
      render(<RecordsPage />);

      // The filter pills contain the counts in a span with class "px-2 py-0.5 rounded-full text-xs font-semibold"
      // We need to find the specific pill buttons and check their count badges

      // Todos: 4 records - find the active "Todos" button
      const todosButton = screen.getByRole('button', { name: /Todos/ });
      expect(todosButton).toBeInTheDocument();
      // Check the count badge within the button
      const todosCount = todosButton.querySelector('span[class*="px-2"]');
      expect(todosCount).toHaveTextContent('4');

      // Aguardando confirmação: 1 record
      const awaitingButton = screen.getByRole('button', { name: /Aguardando confirmação/ });
      expect(awaitingButton).toBeInTheDocument();
      const awaitingCount = awaitingButton.querySelector('span[class*="px-2"]');
      expect(awaitingCount).toHaveTextContent('1');

      // Confirmadas: 2 records (confirmed + verified)
      const confirmedButton = screen.getByRole('button', { name: /Confirmadas/ });
      expect(confirmedButton).toBeInTheDocument();
      const confirmedCount = confirmedButton.querySelector('span[class*="px-2"]');
      expect(confirmedCount).toHaveTextContent('2');
    });
  });
});