import React from 'react';
import { render, screen } from '@testing-library/react';
import DashboardPage from './page';

const mockCollectorUser = {
  id: 'collector-1',
  name: 'João',
  email: 'joao@example.com',
  role: 'COLLECTOR',
  isActive: true,
};

const mockEstablishmentUser = {
  id: 'estab-1',
  name: 'Estabelecimento',
  email: 'estab@example.com',
  role: 'ESTABLISHMENT',
  isActive: true,
};

const mockAdminUser = {
  id: 'admin-1',
  name: 'Admin',
  email: 'admin@example.com',
  role: 'ADMIN',
  isActive: true,
};

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: jest.fn(),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

const { useAuth } = require('@/contexts/AuthContext');

jest.mock('@/lib/api', () => ({
  dashboardApi: { getStats: jest.fn() },
  collectionPointsApi: { getAllList: jest.fn() },
  schedulesApi: { getAllList: jest.fn() },
  recordsApi: { getAllList: jest.fn() },
}));

jest.mock('@tanstack/react-query', () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => {
    if (queryKey[0] === 'dashboardStats') {
      return {
        data: {
          data: {
            totalPoints: 2,
            activePoints: 1,
            fullPoints: 1,
            pendingApprovalPoints: 0,
            totalCollectors: 1,
            activeCollectors: 1,
            totalEstablishments: 1,
            activeEstablishments: 1,
            todaySchedules: 1,
            pendingSchedules: 1,
            inProgressSchedules: 0,
            completedSchedules: 0,
            totalSchedules: 1,
            totalRecords: 1,
            monthRecords: 1,
            pendingVerification: 0,
            overdueSchedules: 0,
            totalVolume: 120,
            monthVolume: 120,
            avgQuality: 4,
          },
        },
        isLoading: false,
      };
    }

    if (queryKey[0] === 'collectionPoints') {
      return {
        data: {
          data: [
            { id: 'point-1', status: 'ACTIVE' },
            { id: 'point-2', status: 'FULL' },
          ],
        },
      };
    }

    if (queryKey[0] === 'schedules') {
      return {
        data: {
          data: [{
            id: 'schedule-1',
            collectionPointId: 'point-1',
            collectionPointName: 'Posto Central',
            collectorId: 'collector-1',
            scheduledDate: '2026-11-20',
            startTime: '08:00',
            endTime: '10:00',
            status: 'PENDING',
            isToday: true,
            isOverdue: false,
          }],
        },
      };
    }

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
        }],
      },
      isLoading: false,
    };
  },
  useMutation: () => ({
    mutate: jest.fn(),
    mutateAsync: jest.fn(),
    isPending: false,
  }),
  useQueryClient: () => ({
    invalidateQueries: jest.fn(),
  }),
}));

describe('DashboardPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('for COLLECTOR role', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({ user: mockCollectorUser });
    });

    it('shows collector summary cards', () => {
      render(<DashboardPage />);

      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Pontos Atribuídos')).toBeInTheDocument();
      expect(screen.getByText('Pontos Ativos')).toBeInTheDocument();
      expect(screen.getByText('Pontos Cheios')).toBeInTheDocument();
      expect(screen.getByText('Agendamentos Hoje')).toBeInTheDocument();
    });

    it('renders recent schedules and collection records for collector', () => {
      render(<DashboardPage />);

      expect(screen.getByText('Meus Agendamentos Atribuídos')).toBeInTheDocument();
      expect(screen.getByText('Minhas Últimas Coletas')).toBeInTheDocument();
      expect(screen.getAllByText('Posto Central').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Pendente').length).toBeGreaterThan(0);
    });

    it('applies collector filters to schedules and records', () => {
      render(<DashboardPage />);

      expect(screen.getByText('120')).toBeInTheDocument();
    });
  });

  describe('for ESTABLISHMENT role', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({ user: mockEstablishmentUser });
    });

    it('shows establishment summary cards', () => {
      render(<DashboardPage />);

      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Meus Pontos')).toBeInTheDocument();
      expect(screen.getByText('Pontos Ativos')).toBeInTheDocument();
      expect(screen.getByText('Pontos Cheios')).toBeInTheDocument();
      expect(screen.getByText('Agendamentos Hoje')).toBeInTheDocument();
    });

    it('renders recent schedules and collection records for establishment', () => {
      render(<DashboardPage />);

      expect(screen.getByText('Próximos Agendamentos')).toBeInTheDocument();
      expect(screen.getByText('Últimas Coletas')).toBeInTheDocument();
      expect(screen.getAllByText('Posto Central').length).toBeGreaterThan(0);
    });
  });

  describe('for ADMIN role', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({ user: mockAdminUser });
    });

    it('shows the 4 main admin cards without approval or verification queues', () => {
      render(<DashboardPage />);

      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Pontos')).toBeInTheDocument();
      expect(screen.getByText('Coletores')).toBeInTheDocument();
      expect(screen.getByText('Estabelecimentos')).toBeInTheDocument();
      expect(screen.getByText('Volume')).toBeInTheDocument();
      expect(screen.queryByText('Pendentes Aprovação')).not.toBeInTheDocument();
      expect(screen.queryByText('Pendentes Verificação')).not.toBeInTheDocument();
    });

    it('does NOT render recent schedules and collection records for admin', () => {
      render(<DashboardPage />);

      // Admin should NOT see "Próximos Agendamentos" or "Últimas Coletas"
      expect(screen.queryByText('Próximos Agendamentos')).not.toBeInTheDocument();
      expect(screen.queryByText('Últimas Coletas')).not.toBeInTheDocument();
      expect(screen.queryByText('Meus Agendamentos Atribuídos')).not.toBeInTheDocument();
      expect(screen.queryByText('Minhas Últimas Coletas')).not.toBeInTheDocument();
    });
  });
});