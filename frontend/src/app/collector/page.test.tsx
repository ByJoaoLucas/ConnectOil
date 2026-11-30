import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import CollectorDashboardPage from './page';

const mockUseQuery = jest.fn();
const mockAcceptSchedule = jest.fn();
const mockArriveSchedule = jest.fn();
const mockMutationFn = jest.fn();

jest.mock('@tanstack/react-query', () => ({
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
  useMutation: ({ mutationFn }: { mutationFn: (id: string) => unknown }) => ({
    mutate: (id: string) => mutationFn(id),
    isPending: false,
  }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));

jest.mock('@/lib/api', () => ({
  schedulesApi: {
    getMySchedules: jest.fn(),
    accept: (...args: unknown[]) => mockAcceptSchedule(...args),
    confirm: jest.fn(),
    start: jest.fn(),
    arrive: (...args: unknown[]) => mockArriveSchedule(...args),
    cancel: jest.fn(),
  },
  collectionPointsApi: { getActiveByCollector: jest.fn() },
  usersApi: {},
}));

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'collector-1', name: 'Coletor', role: 'COLLECTOR' },
  }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: { success: jest.fn(), error: jest.fn() },
}));

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: () => function DynamicMapMock({ points }: { points: unknown[] }) {
    return <div data-testid="collector-map">Mapa interativo: {points.length} pontos</div>;
  },
}));

const availableSchedule = {
  id: 'schedule-1',
  collectionPointId: 'point-1',
  collectionPointName: 'Posto Central',
  collectionPointAddress: 'Rua A, 10',
  collectionPointCity: 'João Pessoa',
  collectionPointState: 'PB',
  collectorId: null,
  scheduledDate: '2026-11-29',
  startTime: '08:00',
  status: 'PENDING',
  isOverdue: false,
  isToday: true,
};

describe('CollectorDashboardPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
      if (queryKey[0] === 'collectorSchedules') {
        return { data: { data: [availableSchedule] }, isLoading: false, refetch: jest.fn() };
      }
      return { data: { data: [] }, isLoading: false };
    });
    mockAcceptSchedule.mockImplementation(mockMutationFn);
    jest.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows available schedules and accepts one after confirmation', () => {
    render(<CollectorDashboardPage />);

    expect(screen.getByText(/João Pessoa\/PB/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /aceitar coleta/i }));

    expect(window.confirm).toHaveBeenCalledWith('Aceitar esta coleta?');
    expect(mockAcceptSchedule).toHaveBeenCalledWith('schedule-1');
  });

  it('refreshes available schedules every three seconds', () => {
    render(<CollectorDashboardPage />);

    expect(mockUseQuery.mock.calls[0][0].refetchInterval).toBe(3000);
  });

  it('lets the collector mark arrival before completing a collection', () => {
    mockUseQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
      if (queryKey[0] === 'collectorSchedules') {
        return {
          data: { data: [{ ...availableSchedule, collectorId: 'collector-1', status: 'EN_ROUTE' }] },
          isLoading: false,
          refetch: jest.fn(),
        };
      }
      return { data: { data: [] }, isLoading: false };
    });

    render(<CollectorDashboardPage />);

    fireEvent.click(screen.getByRole('button', { name: /cheguei/i }));

    expect(window.confirm).toHaveBeenCalledWith('Confirmar que você chegou ao ponto de coleta?');
    expect(mockArriveSchedule).toHaveBeenCalledWith('schedule-1');
    expect(screen.queryByRole('button', { name: /concluir/i })).not.toBeInTheDocument();
  });

  it('only offers completion after arrival', () => {
    mockUseQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
      if (queryKey[0] === 'collectorSchedules') {
        return {
          data: { data: [{ ...availableSchedule, collectorId: 'collector-1', status: 'IN_PROGRESS' }] },
          isLoading: false,
          refetch: jest.fn(),
        };
      }
      return { data: { data: [] }, isLoading: false };
    });

    render(<CollectorDashboardPage />);

    expect(screen.getByRole('button', { name: /concluir/i })).toBeInTheDocument();
  });

  it('shows scheduled points on the map and provides an address fallback without coordinates', () => {
    mockUseQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
      if (queryKey[0] === 'collectorSchedules') {
        return {
          data: {
            data: [
              availableSchedule,
              {
                ...availableSchedule,
                id: 'schedule-2',
                collectionPointId: 'point-2',
                collectionPointName: 'Posto sem coordenadas',
                collectionPointAddress: 'Rua B, 20',
              },
            ],
          },
          isLoading: false,
          refetch: jest.fn(),
        };
      }
      if (queryKey[0] === 'collectorPoints') {
        return {
          data: {
            data: [
              {
                id: 'point-1',
                name: 'Posto Central',
                address: 'Rua A, 10',
                city: 'João Pessoa',
                state: 'PB',
                latitude: -7.1,
                longitude: -34.8,
                status: 'ACTIVE',
              },
              {
                id: 'point-2',
                name: 'Posto sem coordenadas',
                address: 'Rua B, 20',
                city: 'João Pessoa',
                state: 'PB',
                status: 'ACTIVE',
              },
            ],
          },
        };
      }
      return { data: { data: [] }, isLoading: false };
    });

    render(<CollectorDashboardPage />);
    fireEvent.click(screen.getByRole('button', { name: /mapa/i }));

    expect(screen.getByTestId('collector-map')).toHaveTextContent('Mapa interativo: 1 pontos');
    expect(screen.getByText('Pontos com agendamento')).toBeInTheDocument();
    expect(screen.getByText('Posto sem coordenadas')).toBeInTheDocument();
    expect(screen.getByText('Coordenadas não cadastradas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir endereço no Google Maps' })).toHaveAttribute(
      'href',
      expect.stringContaining('google.com/maps/search'),
    );
  });
});
