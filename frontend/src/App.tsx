import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { api, type Contact, type DealPayload, type Organization } from './api';
import { Layout } from './components/Layout';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { SignInPage } from './features/auth/SignInPage';
import { ContactDetailPage } from './features/contacts/ContactDetailPage';
import { ContactsPage } from './features/contacts/ContactsPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { DealDetailPage } from './features/deals/DealDetailPage';
import { DealModal } from './features/deals/DealModal';
import { DealsPage } from './features/deals/DealsPage';
import { OrganizationDetailPage } from './features/organizations/OrganizationDetailPage';
import { OrganizationsPage } from './features/organizations/OrganizationsPage';
import { PipelinePage } from './features/pipeline/PipelinePage';

function AuthenticatedApp() {
  const [newDealOpen, setNewDealOpen] = useState(false);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!newDealOpen) return;
    let cancelled = false;
    Promise.all([api.organizations.list(), api.contacts.list()])
      .then(([orgs, contactList]) => {
        if (cancelled) return;
        setOrganizations(orgs);
        setContacts(contactList);
      })
      .catch(() => {
        // ignore background reference load errors until modal opens
      });
    return () => {
      cancelled = true;
    };
  }, [newDealOpen]);

  async function handleCreateGlobalDeal(
    payload: DealPayload & { name: string },
  ) {
    await api.deals.create(payload);
    setRefreshKey((k) => k + 1);
  }

  return (
    <BrowserRouter>
      <Layout onNewDeal={() => setNewDealOpen(true)}>
        <Routes>
          <Route path="/" element={<DashboardPage refreshKey={refreshKey} />} />
          <Route
            path="/organizations"
            element={<OrganizationsPage refreshKey={refreshKey} />}
          />
          <Route
            path="/organizations/:id"
            element={<OrganizationDetailPage refreshKey={refreshKey} />}
          />
          <Route path="/contacts" element={<ContactsPage />} />
          <Route
            path="/contacts/:id"
            element={<ContactDetailPage refreshKey={refreshKey} />}
          />
          <Route
            path="/deals"
            element={<DealsPage refreshKey={refreshKey} />}
          />
          <Route
            path="/deals/:id"
            element={<DealDetailPage refreshKey={refreshKey} />}
          />
          <Route
            path="/pipeline"
            element={<PipelinePage refreshKey={refreshKey} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>

      <DealModal
        open={newDealOpen}
        deal={null}
        organizations={organizations}
        contacts={contacts}
        onClose={() => setNewDealOpen(false)}
        onSubmit={handleCreateGlobalDeal}
      />
    </BrowserRouter>
  );
}

function AppGate() {
  const { status } = useAuth();

  if (status === 'loading') {
    return <div className="auth-loading">Loading Accountable...</div>;
  }

  if (status === 'unauthenticated') {
    return <SignInPage />;
  }

  return <AuthenticatedApp />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppGate />
    </AuthProvider>
  );
}
