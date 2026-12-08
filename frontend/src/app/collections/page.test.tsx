import React from 'react';
import { render, screen } from '@testing-library/react';
import CollectionsPage from './page';

const mockUseQuery = jest.fn();
const mockUser = { id: 'collector-1', role: 'COLLECTOR' };

jest.mock('@tanstack/react-query', () => ({
  useQuery: (...args: unknown[]) => mockUseQuery(...args),
}));

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

jest.mock('@/lib/api', () => ({
  recordsApi: { getByCollectorAndDateRange: jest.fn() },
  schedulesApi: { getMySchedules: jest.fn() },
}));

describe('CollectionsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows the empty state when there are no collections assigned to the collector', () => {
    mockUseQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => ({
      data: queryKey[1] === 'schedules'
        ? [{
            id: 'available-schedule',
            collectorId: null,
            collectionPointName: 'Ponto disponível',
            scheduledDate: '2026-11-29',
            startTime: '08:00',
            status: 'PENDING',
          }]
        : [],
      isLoading: false,
      isError: queryKey[1] === 'records',
    }));

    render(<CollectionsPage />);

    expect(screen.getByText('Não há coletas atribuídas ou em andamento no momento.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText('Ponto disponível')).not.toBeInTheDocument();
  });

  it('shows assigned collection details and its linked record', () => {
    mockUseQuery.mockImplementation(({ queryKey }: { queryKey: string[] }) => ({
      data: queryKey[1] === 'schedules'
        ? [{
            id: 'schedule-1',
            collectionPointId: 'point-1',
            collectionPointName: 'Ponto Central',
            collectionPointAddress: 'Rua A, 10',
            collectionPointCity: 'João Pessoa',
            collectionPointState: 'PB',
            collectorId: mockUser.id,
            scheduledDate: '2026-11-29',
            startTime: '08:00',
            status: 'IN_PROGRESS',
            estimatedVolumeLiters: 150,
            isOverdue: false,
            isToday: false,
          }]
        : [{
            id: 'record-1',
            scheduleId: 'schedule-1',
            collectorId: mockUser.id,
            collectionDate: '2026-11-29T08:30:00',
            volumeCollectedLiters: 120,
            verifiedByManager: false,
            isHighQuality: false,
            hasContamination: false,
          }],
      isLoading: false,
      isError: false,
    }));

    render(<CollectionsPage />);

    expect(screen.getByRole('heading', { name: 'Ponto Central' })).toBeInTheDocument();
    expect(screen.getByText('Rua A, 10, João Pessoa/PB')).toBeInTheDocument();
    expect(screen.getByText('150 L')).toBeInTheDocument();
    expect(screen.getByText('120 L')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /abrir registro completo/i })).toHaveAttribute('href', '/records/record-1');
  });
});
