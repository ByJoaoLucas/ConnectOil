import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import CollectorDashboardPage from './page';

const mockUseQuery = jest.fn();
const mockAcceptSchedule = jest.fn();
const mockArriveSchedule = jest.fn();
const mockMutationFn = jest.fn();
const mockRouterPush = jest.fn();
const mockDialogConfirm = jest.fn().mockResolvedValue(true);
const mockDialogPrompt = jest.fn().mockResolvedValue('Motivo de teste');
const mockCollectorUser = {
  id: 'collector-1',
  name: 'Coletor',
  role: 'COLLECTOR',
  baseLocationAddress: 'Rua Base, 100',
};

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
  collectionPointsApi: { getNearby: jest.fn() },
  usersApi: {},
}));

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: mockCollectorUser,
  }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockRouterPush }),
}));

jest.mock('@/components/DialogProvider', () => ({
  useDialog: () => ({ confirm: mockDialogConfirm, prompt: mockDialogPrompt, alert: jest.fn() }),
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
    mockCollectorUser.baseLocationAddress = 'Rua Base, 100';
    mockUseQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
      if (queryKey[0] === 'collectorSchedules') {
        return { data: { data: [availableSchedule] }, isLoading: false, refetch: jest.fn(), error: null };
      }
      return { data: { data: [] }, isLoading: false, refetch: jest.fn(), error: null };
    });
    mockAcceptSchedule.mockImplementation(mockMutationFn);
    jest.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('shows available schedules and accepts one after confirmation', () => {
    const { container } = render(<CollectorDashboardPage />);

    expect(screen.getByText(/João Pessoa\/PB/)).toBeInTheDocument();
    expect(container.querySelector('table')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /aceitar coleta/i }));

    expect(screen.getByRole('dialog')).toHaveTextContent(
      'Aceitar esta coleta? Você será atribuído como coletor responsável.',
    );
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /aceitar coleta/i }));
    expect(mockAcceptSchedule).toHaveBeenCalledWith('schedule-1');
  });

  it('warns collectors without a base location and directs them to their profile', () => {
    mockCollectorUser.baseLocationAddress = '';
    render(<CollectorDashboardPage />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Para realizar coletas, informe sua localização-base no perfil.',
    );
    expect(screen.getByRole('button', { name: /aceitar coleta/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /cadastrar localização/i }));
    expect(mockRouterPush).toHaveBeenCalledWith('/profile');
  });

  it('refreshes available schedules every three seconds', () => {
    render(<CollectorDashboardPage />);

    expect(mockUseQuery.mock.calls[0][0].refetchInterval).toBe(3000);
  });

  it('lets the collector mark arrival before completing a collection', async () => {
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

    await waitFor(() => expect(mockDialogConfirm).toHaveBeenCalledWith({
      title: 'Confirmar chegada',
      message: 'Confirma que você chegou ao ponto de coleta?',
      confirmLabel: 'Confirmar chegada',
    }));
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

  it('shows nearby establishments, including unscheduled points, on the map', () => {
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
                establishmentName: 'Restaurante Central',
                address: 'Rua A, 10',
                city: 'João Pessoa',
                state: 'PB',
                latitude: -7.1,
                longitude: -34.8,
                status: 'ACTIVE',
                distanceKm: 2.4,
                contactName: 'Ana',
                contactPhone: '+5583999999999',
                operatingHours: '08:00 às 18:00',
              },
              {
                id: 'point-2',
                name: 'Posto sem coordenadas',
                establishmentName: 'Mercado do Bairro',
                address: 'Rua B, 20',
                city: 'João Pessoa',
                state: 'PB',
                status: 'ACTIVE',
                distanceKm: 4.1,
              },
              {
                id: 'point-3',
                name: 'Ponto sem agendamento',
                establishmentName: 'Mercado Independente',
                address: 'Rua C, 30',
                city: 'João Pessoa',
                state: 'PB',
                latitude: -7.2,
                longitude: -34.9,
                status: 'ACTIVE',
                distanceKm: 7.8,
                currentVolumeLiters: 0,
                capacityLiters: 1000,
              },
            ],
          },
        };
      }
      return { data: { data: [] }, isLoading: false };
    });

    render(<CollectorDashboardPage />);
    fireEvent.click(screen.getByRole('button', { name: /mapa/i }));

    expect(screen.getByTestId('collector-map')).toHaveTextContent('Mapa interativo: 2 pontos');
    expect(screen.getAllByText('Estabelecimentos próximos')).toHaveLength(2);
    expect(screen.getAllByText('Restaurante Central')).toHaveLength(2);
    expect(screen.getAllByText('Mercado do Bairro')).toHaveLength(2);
    expect(screen.getAllByText('Mercado Independente')).toHaveLength(2);
    expect(screen.getAllByText('Posto sem coordenadas')).toHaveLength(3);
    expect(screen.getAllByText('2,4 km').length).toBeGreaterThan(0);
    expect(screen.getByText('Contato: Ana')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+5583999999999' })).toHaveAttribute(
      'href',
      'tel:5583999999999',
    );
    expect(screen.getByText('Funcionamento: 08:00 às 18:00')).toBeInTheDocument();
    expect(screen.getByText('Coordenadas não cadastradas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir endereço no Google Maps' })).toHaveAttribute(
      'href',
      expect.stringContaining('google.com/maps/search'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ver informações de Ponto sem agendamento' }));
    expect(screen.queryByRole('link', { name: 'Agendar coleta neste ponto' })).not.toBeInTheDocument();
  });

  it('lets the collector open nearby point details and accept its scheduled collection', () => {
    mockUseQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
      if (queryKey[0] === 'collectorSchedules') {
        return { data: { data: [availableSchedule] }, isLoading: false, refetch: jest.fn(), error: null };
      }
      if (queryKey[0] === 'collectorPoints') {
        return {
          data: {
            data: [{
              id: 'point-1',
              name: 'Posto Central',
              establishmentName: 'Restaurante Central',
              address: 'Rua A, 10',
              neighborhood: 'Centro',
              city: 'João Pessoa',
              state: 'PB',
              status: 'ACTIVE',
              distanceKm: 2.4,
              currentVolumeLiters: 250,
              capacityLiters: 1000,
              acceptedOilTypes: '["vegetal","animal"]',
              operatingHours: '{"segunda":"08:00-18:00"}',
            }],
          },
          isLoading: false,
        };
      }
      return { data: { data: [] }, isLoading: false, refetch: jest.fn(), error: null };
    });

    render(<CollectorDashboardPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Ver informações de Posto Central' }));

    expect(screen.getAllByRole('heading', { name: 'Posto Central' }).length).toBeGreaterThan(0);
    expect(screen.getByText(/vegetal, animal/)).toBeInTheDocument();
    expect(screen.getAllByText('Segunda-feira: 08:00 às 18:00').length).toBeGreaterThan(0);
    expect(screen.queryByText(/\{"segunda"/)).not.toBeInTheDocument();
    expect(screen.getByText('250 L')).toBeInTheDocument();
    const acceptButtons = screen.getAllByRole('button', { name: 'Aceitar coleta' });
    fireEvent.click(acceptButtons[acceptButtons.length - 1]);

    expect(screen.getByRole('dialog')).toHaveTextContent(
      'Aceitar esta coleta? Você será atribuído como coletor responsável.',
    );
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /aceitar coleta/i }));
    expect(mockAcceptSchedule).toHaveBeenCalledWith('schedule-1');
  });

  it('shows the explicit empty state when no establishments are within 50 km', () => {
    render(<CollectorDashboardPage />);

    expect(screen.getByText(
      'Nenhum estabelecimento foi encontrado em um raio de 50 km da sua localização-base.',
    )).toBeInTheDocument();
  });

  it('does not present a nearby-points API failure as an empty result', () => {
    mockUseQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => {
      if (queryKey[0] === 'collectorSchedules') {
        return { data: { data: [availableSchedule] }, isLoading: false, refetch: jest.fn(), error: null };
      }
      return {
        data: undefined,
        isLoading: false,
        refetch: jest.fn(),
        error: new Error('Geocoding unavailable'),
      };
    });

    render(<CollectorDashboardPage />);

    expect(screen.getByText(/não foi possível buscar os estabelecimentos próximos/i)).toBeInTheDocument();
    expect(screen.queryByText(/nenhum estabelecimento foi encontrado/i)).not.toBeInTheDocument();
  });
});
