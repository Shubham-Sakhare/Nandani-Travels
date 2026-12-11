import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import type { CustomerUser } from '../types/index.ts';
import { apiRequest } from '../lib/api.ts';

interface AuthContextValue {
  customerToken: string | null;
  customer: CustomerUser | null;
  adminToken: string | null;
  admin: CustomerUser | null;
  authLoading: boolean;
  setCustomerSession: (token: string, user: CustomerUser) => void;
  updateCustomerUser: (user: CustomerUser) => void;
  logoutCustomer: () => Promise<void>;
  setAdminSession: (token: string, admin: CustomerUser) => void;
  logoutAdmin: () => Promise<void>;
}

const CUSTOMER_TOKEN_KEY = 'nt_customer_token';
const ADMIN_TOKEN_KEY = 'nt_admin_token';

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [customer, setCustomer] = useState<CustomerUser | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<CustomerUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // On mount — restore sessions from localStorage and validate with backend
  useEffect(() => {
    async function restoreSessions() {
      const savedCustomerToken = localStorage.getItem(CUSTOMER_TOKEN_KEY);
      const savedAdminToken = localStorage.getItem(ADMIN_TOKEN_KEY);

      const tasks: Promise<void>[] = [];

      if (savedCustomerToken) {
        tasks.push(
          apiRequest<{ customer: CustomerUser }>('/api/auth/me', { token: savedCustomerToken })
            .then((data) => {
              setCustomerToken(savedCustomerToken);
              setCustomer(data.customer);
            })
            .catch(() => {
              localStorage.removeItem(CUSTOMER_TOKEN_KEY);
            })
        );
      }

      if (savedAdminToken) {
        tasks.push(
          apiRequest<{ admin: CustomerUser }>('/api/admin/auth/me', { token: savedAdminToken })
            .then((data) => {
              setAdminToken(savedAdminToken);
              setAdmin(data.admin);
            })
            .catch(() => {
              localStorage.removeItem(ADMIN_TOKEN_KEY);
            })
        );
      }

      await Promise.all(tasks);
      setAuthLoading(false);
    }

    restoreSessions();
  }, []);

  const setCustomerSession = useCallback((token: string, user: CustomerUser) => {
    localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    setCustomerToken(token);
    setCustomer(user);
  }, []);

  const updateCustomerUser = useCallback((user: CustomerUser) => {
    setCustomer(user);
  }, []);

  const logoutCustomer = useCallback(async () => {
    if (customerToken) {
      await apiRequest('/api/auth/logout', { method: 'POST', token: customerToken }).catch(() => {});
    }
    localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    setCustomerToken(null);
    setCustomer(null);
  }, [customerToken]);

  const setAdminSession = useCallback((token: string, adminUser: CustomerUser) => {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
    setAdminToken(token);
    setAdmin(adminUser);
  }, []);

  const logoutAdmin = useCallback(async () => {
    if (adminToken) {
      await apiRequest('/api/admin/auth/logout', { method: 'POST', token: adminToken }).catch(() => {});
    }
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setAdminToken(null);
    setAdmin(null);
    // Redirect to home after admin logout
    window.history.pushState({}, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, [adminToken]);

  return (
    <AuthContext.Provider
      value={{
        customerToken,
        customer,
        adminToken,
        admin,
        authLoading,
        setCustomerSession,
        updateCustomerUser,
        logoutCustomer,
        setAdminSession,
        logoutAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
