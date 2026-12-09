import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SchedulesPage from './page';

jest.mock('@/components/DialogProvider', () => ({
  useDialog: () => ({
    confirm: jest.fn().mockResolvedValue(true),
    prompt: jest.fn().mockResolvedValue(null),
    alert: jest.fn(),
  }),
}));

jest.mock('@tanstack/react-query', () => ({
  useQuery: jest.fn(({ queryKey }: { queryKey: string[] }) => {
    // Default mock for ADMIN/COLLECTOR roles
    if (queryKey[0] === 'schedules' && (!queryKey[1] || queryKey[1] !== 'my')) {
      return {
        data: {
          data: [{
            id: 'schedule-1',
            collectionPointId: 'point-1',
            collectionPointName: 'Posto Central',
            collectorId: 'collector-1',
            collectorName: 'João',
            scheduledDate: '2026-11-20',
            startTime: '08:00',
            endTime: '10:00',
            status: 'CONFIRMED',
            estimatedVolumeLiters: 100,
            isOverdue: false,
            isToday: true,
          }],
        },
        isLoading: false,
      };
    }

    if (queryKey[0] === 'collectionPoints' && (!queryKey[1] || queryKey[1] !== 'my')) {
      return { data: { data: [{ id: 'point-1', name: 'Posto Central', city: 'São Paulo', state: 'SP', status: 'ACTIVE' }] } };
    }

    // Mock for establishment
    if (queryKey[0] === 'schedules' && queryKey[1] === 'my') {
      return {
        data: {
          data: [{
            id: 'schedule-1',
            collectionPointId: 'point-1',
            collectionPointName: 'Meu Posto',
            collectorId: null,
            collectorName: null,
            scheduledDate: '2026-11-20',
            startTime: '08:00',
            endTime: '10:00',
            status: 'PENDING',
            estimatedVolumeLiters: 100,
            isOverdue: false,
            isToday: true,
            saleType: 'SALE',
            timeWindow: 'MORNING',
          }],
        },
        isLoading: false,
      };
    }

    if (queryKey[0] === 'collectionPoints' && queryKey[1] === 'my') {
      return {
        data: { data: [{ id: 'point-1', name: 'Meu Posto', city: 'São Paulo', state: 'SP', status: 'ACTIVE' }] },
        isLoading: false,
      };
    }

    return { data: { data: [{ id: 'collector-1', name: 'João', email: 'joao@test.com', isActive: true }] }, isLoading: false };
  }),
  useMutation: () => ({ mutate: jest.fn(), isPending: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));

jest.mock('@/lib/api', () => ({
  schedulesApi: {
    getAllList: jest.fn(),
    getMySchedulesList: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    confirm: jest.fn(),
    start: jest.fn(),
    complete: jest.fn(),
    cancel: jest.fn(),
  },
  collectionPointsApi: {
    getAllList: jest.fn(),
    getMyPointsList: jest.fn(),
  },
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

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: jest.fn(),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

const { useAuth } = require('@/contexts/AuthContext');
const { useQuery } = require('@tanstack/react-query');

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

describe('SchedulesPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('for ADMIN/COLLECTOR roles', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({user: mockCollectorUser});
    });

    it('renders schedules as responsive cards and filters by search', () => {
      const {container} = render(<SchedulesPage/>);

      expect(screen.getByText('Agendamentos')).toBeInTheDocument();
      expect(screen.getAllByText('Posto Central').length).toBeGreaterThan(0);
      expect(container.querySelector('table')).not.toBeInTheDocument();

      fireEvent.change(
          screen.getByPlaceholderText('Buscar por ponto, coletor, observações...'),
          {target: {value: 'inexistente'}},
      );

      expect(screen.getByText('Nenhum agendamento encontrado')).toBeInTheDocument();
    });

    it('filters schedules by status', () => {
      render(<SchedulesPage/>);

      fireEvent.change(screen.getAllByRole('combobox')[0], {target: {value: 'CANCELLED'}});

      expect(screen.getByText('Nenhum agendamento encontrado')).toBeInTheDocument();
    });

    it('shows only one "Atribuída" status option', () => {
      render(<SchedulesPage/>);

      const assignedOptions = screen.getAllByRole('option').filter(
          (option) => option.textContent === 'Atribuída'
      );

      expect(assignedOptions).toHaveLength(1);
    });

    it('does not show "Novo Agendamento" button for COLLECTOR', () => {
      render(<SchedulesPage/>);

      expect(screen.queryByText('Novo Agendamento')).not.toBeInTheDocument();
    });

    it('hides collector field for ESTABLISHMENT role (only ADMIN can choose collector)', () => {
      useAuth.mockReturnValue({user: mockEstablishmentUser});
      render(<SchedulesPage/>);

      fireEvent.click(screen.getByRole('button', {name: 'Novo Agendamento'}));

      expect(screen.queryByLabelText('Coletor *')).not.toBeInTheDocument();
    });
  });

  describe('for ESTABLISHMENT role', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({user: mockEstablishmentUser});
    });

    it('renders "Meus agendamentos" subtitle for establishment', () => {
      render(<SchedulesPage/>);

      expect(screen.getByText('Gerencie seus agendamentos de coleta')).toBeInTheDocument();
    });

    it('waits for authentication to finish before fetching establishment schedules', () => {
      useAuth.mockReturnValue({ user: mockEstablishmentUser, isLoading: true });

      render(<SchedulesPage/>);

      const schedulesQuery = useQuery.mock.calls.find(
        ([options]: [{ queryKey: string[] }]) => options.queryKey[0] === 'schedules' && options.queryKey[1] === 'my',
      );
      expect(schedulesQuery?.[0].enabled).toBe(false);
    });

    it('opens the create schedule modal for establishment', () => {
      render(<SchedulesPage/>);

      fireEvent.click(screen.getByRole('button', {name: 'Novo Agendamento'}));

      expect(screen.getByRole('heading', {name: 'Novo Agendamento'})).toBeInTheDocument();
    });

    it('opens a prefilled schedule form when arriving from a collection point', async () => {
      window.history.pushState({}, '', '/schedules?pointId=point-1');
      render(<SchedulesPage/>);

      expect(screen.getByRole('heading', {name: 'Novo Agendamento'})).toBeInTheDocument();
      await waitFor(() => {
        expect(screen.getByLabelText('Ponto de Coleta *')).toHaveValue('point-1');
      });
      window.history.pushState({}, '', '/schedules');
    });

    it('shows only own collection points in the form', () => {
      render(<SchedulesPage/>);

      fireEvent.click(screen.getByRole('button', {name: 'Novo Agendamento'}));

      expect(screen.getByLabelText('Ponto de Coleta *')).toBeInTheDocument();
      // Should have the establishment's point
      const select = screen.getByLabelText('Ponto de Coleta *');
      expect(select).toHaveValue('');
      fireEvent.click(select);
      // Wait for options to render
      expect(screen.getByText('Meu Posto - São Paulo/SP')).toBeInTheDocument();
    });

    it('hides collector field for establishment', () => {
      render(<SchedulesPage/>);

      fireEvent.click(screen.getByRole('button', {name: 'Novo Agendamento'}));

      expect(screen.queryByLabelText('Coletor *')).not.toBeInTheDocument();
    });

    it('shows saleType field for establishment', () => {
      render(<SchedulesPage/>);

      fireEvent.click(screen.getByRole('button', {name: 'Novo Agendamento'}));

      expect(screen.getByLabelText('Tipo de Operação *')).toBeInTheDocument();
      expect(screen.getByLabelText('Tipo de Operação *')).toHaveValue('SALE');
    });

    it('shows timeWindow field for establishment', () => {
      render(<SchedulesPage/>);

      fireEvent.click(screen.getByRole('button', {name: 'Novo Agendamento'}));

      expect(screen.getByLabelText('Janela de Horário')).toBeInTheDocument();
    });

    it('offers weekday-safe date selection, auto-filled hours from collection point, and an oil type', () => {
      render(<SchedulesPage/>);
      fireEvent.click(screen.getByRole('button', {name: 'Novo Agendamento'}));

      // Horários são preenchidos automaticamente baseados no ponto de coleta
      // Não há mais campos de seleção manual de horário
      expect(screen.queryByLabelText('Horário Início *')).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Horário Fim *')).not.toBeInTheDocument();
      expect(screen.getByLabelText('Tipo de Óleo *')).toHaveValue('vegetal');
      expect(screen.getByRole('option', {name: 'Óleo vegetal'})).toBeInTheDocument();
      expect(screen.getByRole('option', {name: 'Gordura animal'})).toBeInTheDocument();
    });

    it('rejects weekend dates in the schedule form', () => {
      render(<SchedulesPage/>);
      fireEvent.click(screen.getByRole('button', {name: 'Novo Agendamento'}));

      fireEvent.click(screen.getByLabelText('Selecionar data'));
      const calendar = screen.getByRole('dialog', {name: 'Escolha uma data de segunda a sexta'});
      const weekendButtons = Array.from(calendar.querySelectorAll('button[data-date]'))
          .filter((button) => {
            const date = new Date(`${button.getAttribute('data-date')}T12:00:00`);
            return date.getDay() === 0 || date.getDay() === 6;
          });

      expect(weekendButtons.length).toBeGreaterThan(0);
      expect(weekendButtons.every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    });

    it('shows saleType and timeWindow details for establishment without a wide table', () => {
      const {container} = render(<SchedulesPage/>);

      expect(screen.getByText('Tipo')).toBeInTheDocument();
      expect(screen.getByText('Janela')).toBeInTheDocument();
      expect(container.querySelector('table')).not.toBeInTheDocument();
    });

    it('shows collector assignment details for establishment schedules', () => {
      render(<SchedulesPage/>);

      expect(screen.getByText('Coletor')).toBeInTheDocument();
      expect(screen.getByText('Não atribuído')).toBeInTheDocument();
    });

    it('shows Venda badge for SALE type', () => {
      render(<SchedulesPage/>);

      expect(screen.getByText('Venda')).toBeInTheDocument();
    });

    it('shows time window label in table', () => {
      render(<SchedulesPage/>);

      expect(screen.getByText('Manhã (08:00-12:00)')).toBeInTheDocument();
    });

    it('opens cancel modal with 2-hour warning for establishment', () => {
      render(<SchedulesPage/>);

      // Click cancel button for the schedule
      fireEvent.click(screen.getAllByTitle('Cancelar')[0]);

      expect(screen.getByText('Cancelar Agendamento')).toBeInTheDocument();
      expect(screen.getByText(/pelo menos 2 horas de antecedência/i)).toBeInTheDocument();
    });

    it('disables cancel confirm button without reason', () => {
      render(<SchedulesPage/>);

      fireEvent.click(screen.getAllByTitle('Cancelar')[0]);

      const confirmButton = screen.getByText('Confirmar Cancelamento');
      expect(confirmButton).toBeDisabled();
    });

    it('enables cancel confirm button with reason', () => {
      render(<SchedulesPage/>);

      fireEvent.click(screen.getAllByTitle('Cancelar')[0]);

      fireEvent.change(screen.getByPlaceholderText(/Emergência no estabelecimento/), {
        target: {value: 'Teste de cancelamento'},
      });

      const confirmButton = screen.getByText('Confirmar Cancelamento');
      expect(confirmButton).not.toBeDisabled();
    });
  });

  describe('for ADMIN role', () => {
    beforeEach(() => {
      useAuth.mockReturnValue({user: mockAdminUser});
    });

    it('does not show "Novo Agendamento" button for ADMIN', () => {
      render(<SchedulesPage/>);

      expect(screen.queryByText('Novo Agendamento')).not.toBeInTheDocument();
    });

    it('shows schedules without horizontal table scrolling for ADMIN', () => {
      const {container} = render(<SchedulesPage/>);

      expect(screen.getByText('Agendamentos')).toBeInTheDocument();
      expect(screen.getAllByText('Posto Central').length).toBeGreaterThan(0);
      expect(container.querySelector('table')).not.toBeInTheDocument();
    });
  });
});