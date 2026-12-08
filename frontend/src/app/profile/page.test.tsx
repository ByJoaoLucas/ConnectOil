import React from 'react';
import { fireEvent, render, screen, waitFor, act } from '@testing-library/react';
import ProfilePage from './page';
import { AuthProvider } from '@/contexts/AuthContext';

const updateUserMock = jest.fn();
const deleteAccountMock = jest.fn();
const logoutMock = jest.fn();
const mockUpdateProfile = jest.fn();
let mockUserRole = 'ESTABLISHMENT';

jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: '1',
      name: 'João Silva',
      email: 'joao@example.com',
      phoneNumber: '(11) 99999-9999',
      cpf: '12345678901',
      role: mockUserRole,
      isActive: true,
      createdAt: '2024-01-01T00:00:00.000Z',
    },
    updateUser: updateUserMock,
    deleteAccount: deleteAccountMock,
    logout: logoutMock,
  }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('@/lib/api', () => ({
  authApi: {
    updateProfile: (...args: unknown[]) => mockUpdateProfile(...args),
    changePassword: jest.fn(),
  },
}));

jest.mock('next/dynamic', () => ({
  __esModule: true,
  default: () => () => null,
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...props }: any) =>
    React.createElement('a', { href, ...props }, children),
}));

jest.mock('react-hot-toast', () => ({
  success: jest.fn(),
  error: jest.fn(),
}));

describe('ProfilePage', () => {
  beforeEach(() => {
    updateUserMock.mockReset();
    deleteAccountMock.mockReset();
    logoutMock.mockReset();
    mockUpdateProfile.mockReset();
    mockUserRole = 'ESTABLISHMENT';
  });

  const renderProfile = () => {
    return render(
      <AuthProvider>
        <ProfilePage />
      </AuthProvider>
    );
  };

  it('renders profile tab with user info', () => {
    renderProfile();

    expect(screen.getByText('Meu Perfil')).toBeInTheDocument();
    expect(screen.getByText('João Silva')).toBeInTheDocument();
    expect(screen.getByText('joao@example.com')).toBeInTheDocument();
    // Check for role badge (has bg-gray-100 class) - not the dropdown option
    const badges = screen.getAllByText('Estabelecimento');
    expect(badges.length).toBeGreaterThanOrEqual(1);
    const badge = badges.find(el => el.className.includes('bg-gray-100'));
    expect(badge).toBeInTheDocument();
  });

  it('updates profile details without sending email', async () => {
    mockUpdateProfile.mockResolvedValue({ data: { id: '1', email: 'joao@example.com' } });
    renderProfile();

    expect(screen.getByDisplayValue('joao@example.com')).toHaveAttribute('readonly');
    fireEvent.click(screen.getByText('Salvar Alterações'));

    await waitFor(() => {
      expect(mockUpdateProfile).toHaveBeenCalledWith(expect.not.objectContaining({ email: expect.anything() }));
    });
  });

  it('renders Zona de Perigo for ESTABLISHMENT role', () => {
    renderProfile();

    expect(screen.getByText('Zona de Perigo')).toBeInTheDocument();
    expect(screen.getByText('Excluir minha conta')).toBeInTheDocument();
  });

  it('opens delete confirmation modal when clicking delete button', () => {
    renderProfile();

    fireEvent.click(screen.getByText('Excluir conta'));

    expect(screen.getByText('Confirmar exclusão da conta')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('DIGITE EXCLUIR')).toBeInTheDocument();
  });

  it('keeps delete button disabled until EXCLUIR is typed', () => {
    renderProfile();

    fireEvent.click(screen.getByText('Excluir conta'));

    const deleteButton = screen.getByText('Excluir definitivamente');
    expect(deleteButton).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('DIGITE EXCLUIR'), {
      target: { value: 'EXCLUI' },
    });
    expect(deleteButton).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('DIGITE EXCLUIR'), {
      target: { value: 'EXCLUIR' },
    });
    expect(deleteButton).not.toBeDisabled();
  });

  it('calls deleteAccount when EXCLUIR is typed and confirmed', async () => {
    deleteAccountMock.mockResolvedValue(undefined);
    renderProfile();

    fireEvent.click(screen.getByText('Excluir conta'));
    fireEvent.change(screen.getByPlaceholderText('DIGITE EXCLUIR'), {
      target: { value: 'EXCLUIR' },
    });
    fireEvent.click(screen.getByText('Excluir definitivamente'));

    await waitFor(() => {
      expect(deleteAccountMock).toHaveBeenCalled();
    });
  });

  it('does not call deleteAccount if confirmation text is wrong', () => {
    renderProfile();

    fireEvent.click(screen.getByText('Excluir conta'));
    fireEvent.change(screen.getByPlaceholderText('DIGITE EXCLUIR'), {
      target: { value: 'EXCLUI' },
    });
    fireEvent.click(screen.getByText('Excluir definitivamente'));

    expect(deleteAccountMock).not.toHaveBeenCalled();
  });

  it('closes modal when clicking cancel', () => {
    renderProfile();

    fireEvent.click(screen.getByText('Excluir conta'));
    expect(screen.getByText('Confirmar exclusão da conta')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Cancelar'));
    expect(screen.queryByText('Confirmar exclusão da conta')).not.toBeInTheDocument();
  });

  it('closes modal when clicking overlay', () => {
    renderProfile();

    fireEvent.click(screen.getByText('Excluir conta'));
    expect(screen.getByText('Confirmar exclusão da conta')).toBeInTheDocument();

    // Click on the overlay (the fixed div)
    fireEvent.click(document.querySelector('.fixed.inset-0') as HTMLElement);
    expect(screen.queryByText('Confirmar exclusão da conta')).not.toBeInTheDocument();
  });

  it('shows password tab when clicked', () => {
    renderProfile();

    fireEvent.click(screen.getByText('Segurança'));
    expect(screen.getByText(/Senha Atual/)).toBeInTheDocument();
    expect(screen.getByText(/Confirmar Nova Senha/)).toBeInTheDocument();
  });

  it('lets a collector confirm an approximate base location on the map', async () => {
    mockUserRole = 'COLLECTOR';
    mockUpdateProfile
      .mockRejectedValueOnce({
        response: {
          data: {
            errorCode: 'LOCATION_CONFIRMATION_REQUIRED',
            latitude: -7.1,
            longitude: -34.8,
            granularity: 'APPROXIMATE',
            formattedAddress: 'Rua Base, João Pessoa',
          },
        },
      })
      .mockResolvedValueOnce({ data: { id: '1', role: 'COLLECTOR' } });
    renderProfile();

    fireEvent.change(screen.getByPlaceholderText('Rua das Flores, 123'), {
      target: { value: 'Rua Base, 123' },
    });
    fireEvent.change(screen.getByText('Cidade *').parentElement!.querySelector('input')!, {
      target: { value: 'João Pessoa' },
    });
    fireEvent.change(screen.getByText('Estado (UF) *').parentElement!.querySelector('input')!, {
      target: { value: 'PB' },
    });
    fireEvent.click(screen.getByText('Salvar Alterações'));

    expect(await screen.findByText('Confirme sua localização-base')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Confirmar localização e salvar'));

    await waitFor(() => {
      expect(mockUpdateProfile).toHaveBeenCalledTimes(2);
      expect(mockUpdateProfile.mock.calls[1][0]).toMatchObject({
        baseLocationConfirmed: true,
        confirmedBaseLocationLatitude: -7.1,
        confirmedBaseLocationLongitude: -34.8,
      });
    });
  });
});