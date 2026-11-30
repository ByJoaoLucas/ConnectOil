import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import DashboardPage from './page';

let mockUser = {
  id: 'collector-1',
  name: 'João',
  role: 'COLLECTOR',
  email: 'joao@example.com',
  isActive: true,
};
const mockUseQuery = jest.fn();

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
  }),
}));

jest.mock('@/lib/api', () => ({
  dashboardApi: { getStats: jest.fn() },
  collectionPointsApi: { getAllList: jest.fn() },
  schedulesApi: { getAllList: jest.fn() },
  recordsApi: { getAllList: jest.fn() },
  usersApi: { getByRole: jest.fn() },
}));

jest.mock('@tanstack/react-query', () => ({
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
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
    mockUser = {
      id: 'collector-1',
      name: 'João',
      role: 'COLLECTOR',
      email: 'joao@example.com',
      isActive: true,
    };
    mockUseQuery.mockImplementation(({ queryKey }: { queryKey: (string | number)[] }) => {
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
              totalClients: 1,
              activeClients: 0,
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

      if (queryKey[0] === 'dashboardUsers') {
        const role = queryKey[1];
        const page = queryKey[2];
        const usersByRole = {
          ADMIN: { id: 'admin-user-1', name: 'Admin Um', email: 'a1@example.com', isActive: true },
          COLLECTOR: { id: 'collector-1', name: 'Coletor Um', email: 'c1@example.com', isActive: true },
          ESTABLISHMENT: {
            id: 'establishment-1',
            name: 'Estabelecimento Um',
            email: 'e1@example.com',
            establishmentName: 'Mercado Central',
            establishmentCity: 'João Pessoa',
            establishmentState: 'PB',
            isActive: false,
          },
          CLIENT: { id: 'client-1', name: 'Cliente Um', email: 'cl1@example.com', isActive: false },
        };
        const listedUser = page === 1
          ? { id: `${String(role).toLowerCase()}-11`, name: `${String(role)} 11`, email: 'next@example.com', isActive: true }
          : usersByRole[role as keyof typeof usersByRole];
        return {
          data: { content: [listedUser], totalPages: 2, totalElements: 11 },
          isLoading: false,
          isError: false,
          refetch: jest.fn(),
        };
      }

      if (queryKey[0] === 'collectionPoints') {
        return {
          data: { data: [{ id: 'point-1', status: 'ACTIVE' }, { id: 'point-2', status: 'FULL' }] },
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
    });
  });

  it('shows summary cards for collection data', () => {
    render(<DashboardPage />);

    expect(screen.getByText('Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Pontos Atribuídos')).toBeInTheDocument();
    expect(screen.getByText('Pontos Ativos')).toBeInTheDocument();
    expect(screen.getByText('Pontos Cheios')).toBeInTheDocument();
    expect(screen.getByText('Agendamentos Hoje')).toBeInTheDocument();
  });

  it('renders recent schedules and collection records', () => {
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

  it('shows collector, establishment, and client lists separately without an admin list', () => {
    mockUser = { ...mockUser, id: 'admin-1', name: 'Admin', role: 'ADMIN' };

    render(<DashboardPage />);

    expect(screen.queryByRole('heading', { name: 'Administradores' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Coletores' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Estabelecimentos' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Clientes' })).toBeInTheDocument();
    expect(screen.getByText('Coletor Um')).toBeInTheDocument();
    expect(screen.getByText('Estabelecimento Um')).toBeInTheDocument();
    expect(screen.getByText('Cliente Um')).toBeInTheDocument();
    expect(screen.getByText('Mercado Central · João Pessoa · PB')).toBeInTheDocument();
    expect(screen.getAllByText('Ativo')).toHaveLength(1);
    expect(screen.getAllByText('Inativo')).toHaveLength(2);
    expect(mockUseQuery).not.toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['dashboardUsers', 'ADMIN', 0] }),
    );
    expect(mockUseQuery).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['dashboardUsers', 'CLIENT', 0] }),
    );
  });

  it('paginates admin collector users independently', () => {
    mockUser = { ...mockUser, id: 'admin-1', name: 'Admin', role: 'ADMIN' };

    render(<DashboardPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Próxima página de coletores' }));

    expect(mockUseQuery).toHaveBeenCalledWith(
      expect.objectContaining({ queryKey: ['dashboardUsers', 'COLLECTOR', 1] }),
    );
    expect(screen.getByText('COLLECTOR 11')).toBeInTheDocument();
    expect(screen.getByText('Estabelecimento Um')).toBeInTheDocument();
  });
});