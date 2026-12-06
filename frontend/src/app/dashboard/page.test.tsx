import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import DashboardPage from './page';

const mockCollectorUser = {
  id: 'collector-1',
  name: 'João',
  email: 'joao@example.com',
  role: 'COLLECTOR',
  isActive: true,
  baseLocationAddress: 'Rua Base, 100',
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
const mockRouterPush = jest.fn();
let mockDashboardSchedule = {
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
};

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: jest.fn(),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockRouterPush }),
}));

const { useAuth } = require('@/contexts/AuthContext');

jest.mock('@/lib/api', () => ({
  dashboardApi: { getStats: jest.fn() },
  collectionPointsApi: { getAllList: jest.fn() },
  schedulesApi: {
    getAllList: jest.fn(),
    getMySchedules: jest.fn(),
    getEstablishmentSchedulesList: jest.fn(),
    accept: jest.fn().mockResolvedValue({}),
    confirm: jest.fn().mockResolvedValue({}),
    start: jest.fn().mockResolvedValue({}),
    arrive: jest.fn().mockResolvedValue({}),
  },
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
        data: { data: [mockDashboardSchedule] },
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
  useMutation: ({ mutationFn, onSuccess, onError }: {
    mutationFn: (value: string) => Promise<unknown>;
    onSuccess?: (value: unknown) => void;
    onError?: (error: unknown) => void;
  }) => ({
    mutate: jest.fn(),
    mutateAsync: async (value: string) => {
      try {
        const result = await mutationFn(value);
        onSuccess?.(result);
        return result;
      } catch (error) {
        onError?.(error);
        throw error;
      }
    },
    isPending: false,
  }),
  useQueryClient: () => ({
    invalidateQueries: jest.fn(),
  }),
}));

describe('DashboardPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockDashboardSchedule = {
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
    };
  });

  describe('for COLLECTOR role', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({ user: mockCollectorUser });
    });

    it('shows collector summary cards', () => {
      render(<DashboardPage />);

      expect(screen.getByText('Dashboard')).toBeInTheDocument();
      expect(screen.getByText('Agendamentos Hoje')).toBeInTheDocument();
      expect(screen.getByText('Em Andamento')).toBeInTheDocument();
      expect(screen.getByText('Concluídos')).toBeInTheDocument();
      expect(screen.getByText('Volume no Mês')).toBeInTheDocument();
      expect(screen.queryByText('Pontos Atribuídos')).not.toBeInTheDocument();
    });

    it('renders recent schedules and collection records for collector', () => {
      const { container } = render(<DashboardPage />);

      expect(screen.getByText('Agendamentos disponíveis e atribuídos')).toBeInTheDocument();
      expect(screen.getByText('Minhas Últimas Coletas')).toBeInTheDocument();
      expect(screen.getAllByText('Posto Central').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Pendente').length).toBeGreaterThan(0);
      expect(container.querySelector('table')).not.toBeInTheDocument();
    });

    it('applies collector filters to schedules and records', () => {
      render(<DashboardPage />);

      expect(screen.getAllByText(/120\s*L/).length).toBeGreaterThan(0);
    });

    it('confirms an assigned pending schedule with the correct API action', async () => {
      render(<DashboardPage />);

      fireEvent.click(screen.getAllByRole('button', { name: /confirmar/i })[0]);

      const { schedulesApi } = require('@/lib/api');
      expect(schedulesApi.confirm).toHaveBeenCalledWith('schedule-1');
      expect(schedulesApi.accept).not.toHaveBeenCalled();
    });

    it('routes collection completion to the volume registration form', () => {
      mockDashboardSchedule.status = 'IN_PROGRESS';
      render(<DashboardPage />);

      fireEvent.click(screen.getAllByRole('button', { name: /concluir/i })[0]);

      expect(mockRouterPush).toHaveBeenCalledWith('/collector/complete/schedule-1');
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
      expect(screen.getByText('Agendamentos Pendentes')).toBeInTheDocument();
      expect(screen.getByText('Volume Este Mês')).toBeInTheDocument();
      expect(screen.queryByText('Pontos Cheios')).not.toBeInTheDocument();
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