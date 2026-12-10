import React, { createContext, useContext, useState, useCallback } from 'react';
import type { CustomerUser } from '../types/index.ts';
import { apiRequest } from '../lib/api.ts';

interface AuthContextValue {
  customerToken: string | null;
  customer: CustomerUser | null;
  adminToken: string | null;
  admin: CustomerUser | null;
  setCustomerSession: (token: string, user: CustomerUser) => void;
  updateCustomerUser: (user: CustomerUser) => void;
  logoutCustomer: () => Promise<void>;
  setAdminSession: (token: string, admin: CustomerUser) => void;
  logoutAdmin: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Tokens stay strictly in React memory (never localStorage or sessionStorage)
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [customer, setCustomer] = useState<CustomerUser | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<CustomerUser | null>(null);

  const setCustomerSession = useCallback((token: string, user: CustomerUser) => {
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
    setCustomerToken(null);
    setCustomer(null);
  }, [customerToken]);

  const setAdminSession = useCallback((token: string, adminUser: CustomerUser) => {
    setAdminToken(token);
    setAdmin(adminUser);
  }, []);

  const logoutAdmin = useCallback(async () => {
    if (adminToken) {
      await apiRequest('/api/admin/auth/logout', { method: 'POST', token: adminToken }).catch(() => {});
    }
    setAdminToken(null);
    setAdmin(null);
  }, [adminToken]);

  return (
    <AuthContext.Provider
      value={{
        customerToken,
        customer,
        adminToken,
        admin,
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
