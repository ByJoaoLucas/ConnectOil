import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import RegisterPage from './page';

const registerMock = jest.fn();
const pushMock = jest.fn();
const refreshMock = jest.fn();

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ register: registerMock }),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({
    push: pushMock,
    refresh: refreshMock,
  }),
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: any) =>
    React.createElement('a', { href, ...props }, children),
}));

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: () => function DynamicMapMock({
    onSelect,
  }: {
    onSelect: (location: { latitude: number; longitude: number }) => void;
  }) {
    return (
      <button
        type="button"
        onClick={() => onSelect({ latitude: -7.2, longitude: -34.9 })}
      >
        Selecionar ponto alternativo
      </button>
    );
  },
}));

jest.mock('react-hot-toast', () => ({
  success: jest.fn(),
  error: jest.fn(),
}));

describe('RegisterPage', () => {
  beforeEach(() => {
    registerMock.mockReset();
    pushMock.mockReset();
    refreshMock.mockReset();
  });

  it('renders collector registration fields', () => {
    render(<RegisterPage />);

    expect(screen.getByText('Crie sua conta para começar')).toBeInTheDocument();
    expect(screen.getByText('Sou coletor')).toBeInTheDocument();
    expect(screen.getByLabelText('CPF')).toBeInTheDocument();
  });

  it('switches to establishment fields', () => {
    render(<RegisterPage />);

    fireEvent.click(screen.getByText('Sou estabelecimento'));

    expect(screen.getByLabelText('CNPJ')).toBeInTheDocument();
    expect(screen.getByLabelText('Nome do estabelecimento')).toBeInTheDocument();
  });

  it('shows validation errors for invalid collector data', async () => {
    render(<RegisterPage />);

    fireEvent.click(screen.getByText('Criar conta'));

    await waitFor(() => {
      expect(screen.getByText('Nome deve ter pelo menos 2 caracteres')).toBeInTheDocument();
      expect(screen.getByText('E-mail inválido')).toBeInTheDocument();
      expect(screen.getByText('CPF deve conter exatamente 11 dígitos')).toBeInTheDocument();
    });
  });

  it('submits collector registration and redirects', async () => {
    registerMock.mockResolvedValue(undefined);
    render(<RegisterPage />);

    fireEvent.change(screen.getByLabelText('Nome completo'), { target: { value: 'Maria Silva' } });
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'maria@example.com' } });
    fireEvent.change(screen.getByLabelText('CPF'), { target: { value: '12345678901' } });
    fireEvent.change(screen.getByLabelText('Endereço-base do coletor *'), { target: { value: 'Rua Base, 123' } });
    fireEvent.change(screen.getByLabelText('Cidade *'), { target: { value: 'João Pessoa' } });
    fireEvent.change(screen.getByLabelText('Estado *'), { target: { value: 'PB' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'Senha@123' } });
    fireEvent.change(screen.getByLabelText('Confirmar senha'), { target: { value: 'Senha@123' } });

    fireEvent.click(screen.getByText('Criar conta'));

    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledWith(expect.objectContaining({
        name: 'Maria Silva',
        email: 'maria@example.com',
        cpf: '12345678901',
        role: 'COLLECTOR',
        baseLocationAddress: 'Rua Base, 123',
        baseLocationCity: 'João Pessoa',
        baseLocationState: 'PB',
      }));
      expect(pushMock).toHaveBeenCalledWith('/dashboard');
      expect(refreshMock).toHaveBeenCalled();
    });
  });

  it('lets the collector confirm a manually selected map location when Google is imprecise', async () => {
      registerMock
        .mockRejectedValueOnce({
          response: {
            data: {
              errorCode: 'LOCATION_CONFIRMATION_REQUIRED',
              latitude: -7.1,
              longitude: -34.8,
              granularity: 'GEOMETRIC_CENTER',
              formattedAddress: 'Rio Tinto, PB',
            },
          },
        })
        .mockResolvedValueOnce(undefined);
      render(<RegisterPage />);

      fireEvent.change(screen.getByLabelText('Nome completo'), { target: { value: 'Maria Silva' } });
      fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'maria@example.com' } });
      fireEvent.change(screen.getByLabelText('CPF'), { target: { value: '12345678901' } });
      fireEvent.change(screen.getByLabelText('Endereço-base do coletor *'), { target: { value: 'Rua Base, 123' } });
      fireEvent.change(screen.getByLabelText('Cidade *'), { target: { value: 'Rio Tinto' } });
      fireEvent.change(screen.getByLabelText('Estado *'), { target: { value: 'PB' } });
      fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'Senha@123' } });
      fireEvent.change(screen.getByLabelText('Confirmar senha'), { target: { value: 'Senha@123' } });
      fireEvent.click(screen.getByText('Criar conta'));

      expect(await screen.findByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText(/Precisão informada: GEOMETRIC_CENTER/)).toBeInTheDocument();
      fireEvent.click(screen.getByText('Selecionar ponto alternativo'));
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar localização e continuar' }));

      await waitFor(() => {
        expect(registerMock).toHaveBeenCalledTimes(2);
        expect(registerMock).toHaveBeenLastCalledWith(expect.objectContaining({
          baseLocationConfirmed: true,
          confirmedBaseLocationLatitude: -7.2,
          confirmedBaseLocationLongitude: -34.9,
        }));
        expect(pushMock).toHaveBeenCalledWith('/dashboard');
    });
  });
});
