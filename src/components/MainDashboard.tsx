import React, { useState, useEffect, useRef } from 'react';
import { 
  LayoutDashboard, 
  CheckCircle, 
  DollarSign, 
  Package, 
  Archive,
  Plus,
  Upload,
  X,
  ExternalLink,
  LogOut,
  User,
  Shield,
  Crown,
  Zap,
  Users,
  Edit3,
  Bell,
  Send,
  Loader,
  Wrench
} from 'lucide-react';
import type { Shoot } from '../App';
import { useAuth } from '../context/AuthContext';
import { ShootIpChip } from './ShootIpChip';
import { matchesShootIpFilter, type ShootIpFilter } from '../lib/shootIp';
import { buildVendorQuoteLink } from '../lib/shootVendorLink';
import { shootRowActionPhase, shootsForTableRow, type ShootRow } from '../lib/shootLifecycle';
import { apiUrl } from '../lib/api';
import { ENABLE_VENDOR_FLOW } from '../lib/appConstants';

interface MainDashboardProps {
  shoots: Shoot[];
  onSendToVendor: (shootId: string) => void;
  onOpenVendorLink: (shootId: string) => void;
  onCancelVendorRequest: (shootId: string) => void;
  onOpenApprovals: () => void;
  onOpenInvoice: (shootId: string) => void;
  onOpenNewRequest: () => void;
  onOpenFinance: () => void;
  onOpenCatalog: () => void;
  onOpenArchive: () => void;
  onOpenRolePanel?: () => void;
  onOpenSlackSettings?: () => void;
  onOpenRepairs?: () => void;
  // Auth props
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  userName?: string;
  userEmail?: string;
  onLogout?: () => void;
  onEditShoot?: (shootId: string) => void;
}

type NavItem = 'active' | 'approvals' | 'finance' | 'catalog' | 'archive';
type FilterType = 'all' | 'new_request' | 'approvals_pending' | 'active_shoots' | 'pending_invoice';

export function MainDashboard({ 
  shoots, 
  onSendToVendor,
  onOpenInvoice,
  onOpenApprovals,
  onOpenVendorLink,
  onCancelVendorRequest,
  onOpenNewRequest,
  onOpenFinance,
  onOpenCatalog,
  onOpenArchive,
  onOpenRolePanel,
  onOpenSlackSettings,
  onOpenRepairs,
  isAdmin = false,
  isSuperAdmin = false,
  userName = 'User',
  userEmail = '',
  onLogout,
  onEditShoot
}: MainDashboardProps) {
  const { moduleAccess } = useAuth();
  const [activeNav, setActiveNav] = useState<NavItem>('active');
  const [selectedFilter, setSelectedFilter] = useState<FilterType>('all');
  const [ipFilter, setIpFilter] = useState<ShootIpFilter>('all');
  // Quick Notify state
  const [slackWebhook, setSlackWebhook] = useState('');
  const [slackMembers, setSlackMembers] = useState<{ name: string; slack_id: string }[]>([]);
  const [notifyOpenFor, setNotifyOpenFor] = useState<string | null>(null); // shootId
  const [notifyInput, setNotifyInput] = useState('');
  const [notifyStatus, setNotifyStatus] = useState<Record<string, 'idle' | 'sending' | 'sent' | 'error'>>({});
  const notifyRef = useRef<HTMLDivElement>(null);

  // Fetch Slack settings once
  useEffect(() => {
    fetch(apiUrl('/api/slack/settings'))
      .then(r => r.json())
      .then(data => {
        setSlackWebhook(data.webhook_url || '');
        try {
          const m = typeof data.mentions === 'string' ? JSON.parse(data.mentions) : (data.mentions || []);
          setSlackMembers(m);
        } catch { setSlackMembers([]); }
      })
      .catch(() => {});
  }, []);

  // Close notify dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (notifyRef.current && !notifyRef.current.contains(e.target as Node)) {
        setNotifyOpenFor(null);
        setNotifyInput('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const sendQuickNotify = async (shoot: Shoot, memberName: string, slackId?: string) => {
    if (!slackWebhook) return;
    const key = `${shoot.id}:${memberName}`;
    setNotifyStatus(p => ({ ...p, [key]: 'sending' }));
    const mention = slackId ? `<@${slackId}>` : `@${memberName}`;
    const APP_URL = 'https://pre-production-poc-production.up.railway.app';
    const statusLabel: Record<string, string> = {
      new_request: 'New Request', with_vendor: 'Waiting for Quote',
      with_swati: 'Approval Pending', ready_for_shoot: 'Active Shoot',
      pending_invoice: 'Upload Invoice Pending', completed: 'Completed',
    };
    const text = `${mention} — *${shoot.name}* needs your attention.\nStatus: *${statusLabel[shoot.status] || shoot.status}*\nDate: ${shoot.date}`;
    try {
      const res = await fetch(apiUrl('/api/slack/notify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhook_url: slackWebhook,
          text,
          blocks: [
            { type: 'section', text: { type: 'mrkdwn', text } },
            {
              type: 'actions',
              elements: [{
                type: 'button',
                text: { type: 'plain_text', text: 'Open in App →', emoji: true },
                url: `${APP_URL}?shootId=${shoot.id}`,
                style: 'primary',
              }]
            }
          ],
        }),
      });
      setNotifyStatus(p => ({ ...p, [key]: res.ok ? 'sent' : 'error' }));
      setTimeout(() => setNotifyStatus(p => { const n = { ...p }; delete n[key]; return n; }), 3000);
    } catch {
      setNotifyStatus(p => ({ ...p, [key]: 'error' }));
      setTimeout(() => setNotifyStatus(p => { const n = { ...p }; delete n[key]; return n; }), 3000);
    }
  };

  // Helper to count unique request groups (multi-shoots count as 1)
  const getGroupedCountForStatus = (status: string) => {
    const filtered = shoots.filter(s => s.status === status);
    const groupIds = new Set<string>();
    let standaloneCount = 0;
    
    filtered.forEach(s => {
      if (s.requestGroupId) {
        groupIds.add(s.requestGroupId);
      } else {
        standaloneCount++;
      }
    });
    
    return groupIds.size + standaloneCount;
  };

  const approvalsPending = getGroupedCountForStatus('with_swati');

  // Count all active (non-completed) shoots - grouped (excludes shoots with PDFs uploaded)
  const allActiveFiltered = shoots.filter(s =>
    s.status === 'with_swati' ||
    s.status === 'with_vendor' ||
    s.status === 'new_request' ||
    s.status === 'ready_for_shoot' ||
    (s.status === 'pending_invoice' && !s.invoiceFile)
  );
  const allActiveGroupIds = new Set<string>();
  let allActiveStandalone = 0;
  allActiveFiltered.forEach(s => {
    if (s.requestGroupId) {
      allActiveGroupIds.add(s.requestGroupId);
    } else {
      allActiveStandalone++;
    }
  });
  const allActiveCount = allActiveGroupIds.size + allActiveStandalone;

  const summaryCards = [
    { 
      id: 'all' as FilterType, 
      title: 'All', 
      count: allActiveCount,
      color: '#1F2937' 
    },
    { 
      id: 'new_request' as FilterType, 
      title: 'New Requests', 
      count: getGroupedCountForStatus('new_request'),
      color: '#2D60FF' 
    },
    { 
      id: 'approvals_pending' as FilterType, 
      title: 'Approvals Pending', 
      count: approvalsPending,
      color: '#F2994A' 
    },
    { 
      id: 'active_shoots' as FilterType, 
      title: 'Active Shoots', 
      count: getGroupedCountForStatus('ready_for_shoot'),
      color: '#27AE60' 
    },
    { 
      id: 'pending_invoice' as FilterType, 
      title: 'Pending Invoice', 
      count: (() => {
        const filtered = shoots.filter(s => s.status === 'pending_invoice' && !s.invoiceFile);
        const groupIds = new Set<string>();
        let standaloneCount = 0;
        filtered.forEach(s => {
          if (s.requestGroupId) {
            groupIds.add(s.requestGroupId);
          } else {
            standaloneCount++;
          }
        });
        return groupIds.size + standaloneCount;
      })(),
      color: '#9B51E0' 
    },
  ];

  // Group shoots by requestGroupId - multi-shoot requests appear as one row
  // Maintains original order (newest first based on createdAt from API)
  const groupShoots = (shootsList: Shoot[]): (Shoot & { groupedShoots?: Shoot[], shootCount?: number })[] => {
    const grouped: Map<string, Shoot[]> = new Map();
    const seenGroups = new Set<string>();
    const result: (Shoot & { groupedShoots?: Shoot[], shootCount?: number })[] = [];
    
    // First pass: collect all shoots by group
    shootsList.forEach(shoot => {
      if (shoot.requestGroupId) {
        const existing = grouped.get(shoot.requestGroupId) || [];
        existing.push(shoot);
        grouped.set(shoot.requestGroupId, existing);
      }
    });
    
    // Second pass: maintain original order while grouping
    shootsList.forEach(shoot => {
      if (shoot.requestGroupId) {
        // Only add the group once (when we first encounter it)
        if (!seenGroups.has(shoot.requestGroupId)) {
          seenGroups.add(shoot.requestGroupId);
          const groupShoots = grouped.get(shoot.requestGroupId) || [shoot];
          result.push({
            ...groupShoots[0],
            groupedShoots: groupShoots,
            shootCount: groupShoots.length
          });
        }
      } else {
        // Standalone shoot - add in order
        result.push({ ...shoot, shootCount: 1 });
      }
    });
    
    return result;
  };

  // Filter table data based on selected filter
  const getFilteredData = () => {
    let filtered: Shoot[] = [];
    
    if (selectedFilter === 'all') {
      filtered = shoots.filter(s => 
        s.status === 'with_swati' || 
        s.status === 'with_vendor' ||
        s.status === 'new_request' ||
        s.status === 'ready_for_shoot'
      );
    } else if (selectedFilter === 'new_request') {
      filtered = shoots.filter(s => s.status === 'new_request');
    } else if (selectedFilter === 'approvals_pending') {
      filtered = shoots.filter(s => s.status === 'with_swati');
    } else if (selectedFilter === 'active_shoots') {
      filtered = shoots.filter(s => s.status === 'ready_for_shoot');
    } else if (selectedFilter === 'pending_invoice') {
      filtered = shoots.filter(s => s.status === 'pending_invoice' && !s.invoiceFile);
    }

    if (ipFilter !== 'all') {
      filtered = filtered.filter((s) => matchesShootIpFilter(s, ipFilter));
    }
    
    // Group multi-shoot requests
    return groupShoots(filtered);
  };

  const tableData = getFilteredData();

  const getTableHeader = () => {
    if (selectedFilter === 'approvals_pending') return 'Requests Waiting for Approval';
    if (selectedFilter === 'new_request') return 'New Shoot Requests';
    if (selectedFilter === 'active_shoots') return 'Active Shoots';
    if (selectedFilter === 'pending_invoice') return 'Shoots Pending Invoice';
    return 'All Active Shoots';
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending_invoice':
        return { label: 'Shoot Completed', bg: '#F3E8FF', color: '#9B51E0' };
      case 'with_swati':
        return { label: 'Approval Pending', bg: '#FEF3E2', color: '#F2994A' };
      case 'with_vendor':
        return { label: 'Waiting for Quote', bg: '#FEF3C7', color: '#D97706' };
      case 'new_request':
        return { label: 'New Request', bg: '#EFF6FF', color: '#2D60FF' };
      case 'ready_for_shoot':
        return { label: 'Active Shoot', bg: '#E8F5E9', color: '#27AE60' };
      default:
        return { label: status, bg: '#F3F4F6', color: '#6B7280' };
    }
  };

  const [linkCopiedFor, setLinkCopiedFor] = useState<string | null>(null);

  const copyVendorLink = async (row: ShootRow) => {
    const link = buildVendorQuoteLink(row);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
      } else {
        const ta = document.createElement('textarea');
        ta.value = link;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setLinkCopiedFor(row.id);
      window.setTimeout(() => setLinkCopiedFor(null), 2000);
    } catch {
      alert('Could not copy link. Please copy manually:\n\n' + link);
    }
  };

  const canEditRow = (row: ShootRow) => {
    if (!isAdmin || !onEditShoot) return false;
    return shootsForTableRow(row).some(
      (shoot) =>
        !shoot.invoiceFile &&
        (shoot.status === 'new_request' ||
          shoot.status === 'with_vendor' ||
          shoot.status === 'with_swati' ||
          shoot.status === 'ready_for_shoot' ||
          shoot.status === 'pending_invoice'),
    );
  };

  const canEdit = (shoot: Shoot) =>
    isAdmin &&
    !!onEditShoot &&
    !shoot.invoiceFile &&
    (shoot.status === 'new_request' ||
      shoot.status === 'with_vendor' ||
      shoot.status === 'with_swati' ||
      shoot.status === 'ready_for_shoot' ||
      shoot.status === 'pending_invoice');

  const editBtn = (shoot: Shoot) =>
    canEdit(shoot) ? (
      <button
        onClick={() => onEditShoot!(shoot.id)}
        className="px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100 transition-colors flex items-center gap-1 text-sm whitespace-nowrap"
        title="Edit shoot (Admin only)"
      >
        <Edit3 className="w-3.5 h-3.5" />
        Edit
      </button>
    ) : null;

  const getActionButton = (row: ShootRow) => {
    const phase = shootRowActionPhase(row);

    if (phase === 'pending_invoice') {
      return (
        <button
          onClick={() => onOpenInvoice(row.id)}
          className="px-4 py-2 rounded-lg border-2 transition-colors flex items-center gap-2 text-sm font-medium hover:bg-orange-50 whitespace-nowrap"
          style={{ borderColor: '#F2994A', color: '#F2994A' }}
        >
          <Upload className="w-4 h-4" />
          Upload Invoice
        </button>
      );
    }
    if (phase === 'pending_approval') {
      return (
        <button
          onClick={onOpenApprovals}
          className="px-4 py-2 rounded-lg text-white text-sm font-medium transition-colors hover:opacity-90 whitespace-nowrap"
          style={{ backgroundColor: '#2D60FF' }}
        >
          Review for Approval
        </button>
      );
    }
    if (phase === 'waiting_for_quote') {
      return (
        <div className="flex flex-col items-start gap-1.5">
          <span
            className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap"
            style={{ backgroundColor: '#FEF3C7', color: '#D97706' }}
          >
            Waiting for Quote
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyVendorLink(row)}
              className="text-xs font-medium hover:underline"
              style={{ color: '#2563EB' }}
            >
              {linkCopiedFor === row.id ? 'Copied!' : 'Copy link'}
            </button>
            <span className="text-gray-300">|</span>
            <button
              type="button"
              onClick={() => onCancelVendorRequest(row.id)}
              className="text-xs font-medium text-gray-500 hover:text-gray-800 hover:underline"
            >
              Cancel vendor request
            </button>
          </div>
        </div>
      );
    }
    if (phase === 'send_to_vendor' && ENABLE_VENDOR_FLOW) {
      return (
        <button
          onClick={() => onSendToVendor(row.id)}
          className="px-4 py-2 rounded-lg text-white text-sm font-medium transition-colors hover:opacity-90 whitespace-nowrap"
          style={{ backgroundColor: '#2D60FF' }}
        >
          Send to Vendor
        </button>
      );
    }
    if (phase === 'ready_for_shoot') {
      return (
        <a
          href={`?shootId=${encodeURIComponent(row.id)}&view=dashboard`}
          className="text-sm font-medium hover:underline whitespace-nowrap"
          style={{ color: '#2563EB' }}
        >
          View shoot
        </a>
      );
    }
    return null;
  };

  return (
    <div className="flex h-screen" style={{ backgroundColor: '#F5F7FA' }}>
      {/* Left Sidebar */}
      <div 
        className="w-64 flex flex-col"
        style={{ backgroundColor: '#1F2937' }}
      >
        {/* Logo/Brand */}
        <div className="px-6 py-6 border-b" style={{ borderColor: '#374151' }}>
          <h2 className="text-white text-xl">ShootFlow</h2>
        </div>

        {/* Navigation Menu */}
        <nav className="flex-1 px-4 py-6 space-y-2">
          <button
            onClick={() => {
              setActiveNav('active');
              setSelectedFilter('all');
            }}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors"
            style={{
              backgroundColor: activeNav === 'active' ? '#2D60FF' : 'transparent',
              color: activeNav === 'active' ? 'white' : '#9CA3AF'
            }}
          >
            <LayoutDashboard className="w-5 h-5" />
            <span>Active Shoots</span>
          </button>

          {moduleAccess.repairs && onOpenRepairs && (
            <button
              onClick={onOpenRepairs}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors hover:bg-gray-700"
              style={{ color: '#9CA3AF' }}
            >
              <Wrench className="w-5 h-5" />
              <span>IT Assets &amp; Repairs</span>
            </button>
          )}

          <button
            onClick={() => {
              setActiveNav('approvals');
              onOpenApprovals();
            }}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors relative"
            style={{
              backgroundColor: activeNav === 'approvals' ? '#2D60FF' : 'transparent',
              color: activeNav === 'approvals' ? 'white' : '#9CA3AF'
            }}
          >
            <CheckCircle className="w-5 h-5" />
            <span>Approvals</span>
            {approvalsPending > 0 && (
              <span 
                className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-xs"
                style={{ backgroundColor: '#F2994A', color: 'white' }}
              >
                {approvalsPending}
              </span>
            )}
          </button>

          <button
            onClick={() => {
              setActiveNav('finance');
              onOpenFinance();
            }}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors"
            style={{
              backgroundColor: activeNav === 'finance' ? '#2D60FF' : 'transparent',
              color: activeNav === 'finance' ? 'white' : '#9CA3AF'
            }}
          >
            <DollarSign className="w-5 h-5" />
            <span>Finance & Invoices</span>
          </button>

          <button
            onClick={() => {
              setActiveNav('catalog');
              onOpenCatalog();
            }}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors"
            style={{
              backgroundColor: activeNav === 'catalog' ? '#2D60FF' : 'transparent',
              color: activeNav === 'catalog' ? 'white' : '#9CA3AF'
            }}
          >
            <Package className="w-5 h-5" />
            <span>Catalog</span>
          </button>

          <button
            onClick={onOpenArchive}
            className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors hover:bg-gray-700"
            style={{ color: '#9CA3AF' }}
          >
            <Archive className="w-5 h-5" />
            <span>Archive</span>
          </button>

          {/* Slack Integration — visible to admin and super_admin */}
          {isAdmin && onOpenSlackSettings && (
            <button
              onClick={onOpenSlackSettings}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors hover:bg-gray-700"
              style={{ color: '#9CA3AF' }}
            >
              <Zap className="w-5 h-5" />
              <span>Slack Integration</span>
            </button>
          )}

          {onOpenRolePanel && (
            <button
              onClick={onOpenRolePanel}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-left transition-colors hover:bg-gray-700"
              style={{ color: '#9CA3AF' }}
            >
              <Users className="w-5 h-5" />
              <span>Role Panel</span>
            </button>
          )}

        </nav>

        {/* User Profile */}
        <div className="px-4 py-4 border-t" style={{ borderColor: '#374151' }}>
          <div className="flex items-center gap-3 px-2 mb-3">
            <div 
              className="w-10 h-10 rounded-full flex items-center justify-center text-white flex-shrink-0"
              style={{ backgroundColor: isSuperAdmin ? '#C2410C' : isAdmin ? '#8B5CF6' : '#2D60FF' }}
            >
              {isSuperAdmin ? <Crown className="w-5 h-5" /> : isAdmin ? <Shield className="w-5 h-5" /> : <User className="w-5 h-5" />}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-white text-sm font-medium truncate">
                {userName || (isSuperAdmin ? 'Super Admin' : isAdmin ? 'Admin' : 'Pre-production Team')}
              </div>
              <div className="text-gray-400 text-xs flex items-center gap-1">
                {isSuperAdmin ? (
                  <span className="px-1.5 py-0.5 bg-orange-500/20 text-orange-300 rounded text-xs">Super Admin</span>
                ) : isAdmin ? (
                  <span className="px-1.5 py-0.5 bg-purple-500/20 text-purple-300 rounded text-xs">Administrator</span>
                ) : (
                  <span className="px-1.5 py-0.5 bg-blue-500/20 text-blue-300 rounded text-xs">Team Member</span>
                )}
              </div>
            </div>
          </div>
          {onLogout && (
            <button
              onClick={onLogout}
              className="w-full flex items-center gap-2 px-4 py-2 rounded-lg text-gray-400 hover:text-white hover:bg-gray-700 transition-colors text-sm"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-auto">
        {/* Top Header */}
        <div className="bg-white border-b border-gray-200 px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-gray-900">Production Overview</h1>
              <p className="text-gray-500 text-sm">Manage your shoots and workflows</p>
            </div>
            <button
              onClick={onOpenNewRequest}
              className="px-8 py-3 rounded-full text-white flex items-center gap-2 transition-colors font-medium hover:opacity-90"
              style={{ backgroundColor: '#2D60FF' }}
            >
              <Plus className="w-5 h-5" />
              New Shoot Request
            </button>
          </div>
        </div>

        {/* Summary Widgets */}
        <div className="px-8 py-8">
          <div className="grid gap-4 mb-8" style={{ gridTemplateColumns: 'repeat(5, minmax(0, 1fr))' }}>
            {summaryCards.map((card) => {
              const isActive = selectedFilter === card.id;
              
              return (
                <button
                  key={card.id}
                  onClick={() => setSelectedFilter(card.id)}
                  className="bg-white rounded-xl p-6 text-left transition-all cursor-pointer"
                  style={{
                    border: isActive ? '2px solid #2D60FF' : '1px solid #E5E7EB',
                    boxShadow: isActive ? '0 4px 12px rgba(45, 96, 255, 0.2)' : '0 1px 3px rgba(0,0,0,0.1)',
                  }}
                >
                  <div className="text-sm text-gray-500 mb-2">{card.title}</div>
                  <div className="text-3xl" style={{ color: isActive ? '#2D60FF' : card.color }}>
                    {card.count}
                  </div>
                </button>
              );
            })}
          </div>

          {/* The Data Table */}
          <div 
            className="bg-white rounded-xl border border-gray-200"
            style={{ boxShadow: '0 1px 3px rgba(0,0,0,0.1)' }}
          >
            {/* Table Header */}
            <div className="px-6 py-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-gray-900">{getTableHeader()}</h2>
              <label className="flex items-center gap-2 text-sm text-gray-600">
                <select
                  value={ipFilter}
                  onChange={(e) => setIpFilter(e.target.value as ShootIpFilter)}
                  className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All IPs</option>
                  <option value="Varsity">Varsity</option>
                  <option value="ZO">ZO</option>
                  <option value="Zero1">Zero1</option>
                  <option value="Other">Other</option>
                  <option value="unassigned">Unassigned</option>
                </select>
              </label>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full table-fixed">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-sm text-gray-700 font-medium w-[30%]">Shoot Name</th>
                    {selectedFilter === 'approvals_pending' && (
                      <th className="px-6 py-3 text-left text-sm text-gray-700 font-medium w-[15%]">Vendor</th>
                    )}
                    <th className="px-6 py-3 text-left text-sm text-gray-700 font-medium w-[18%]">Dates</th>
                    {selectedFilter === 'approvals_pending' && (
                      <th className="px-6 py-3 text-left text-sm text-gray-700 font-medium w-[12%]">Total Quote</th>
                    )}
                    <th className="px-6 py-3 text-left text-sm text-gray-700 font-medium w-[13%]">Status</th>
                    <th className="px-6 py-3 text-left text-sm text-gray-700 font-medium w-[20%]">Action</th>
                    {isAdmin && <th className="px-3 py-3 text-center text-sm text-gray-700 font-medium w-[8%]">Edit</th>}
                    {isAdmin && <th className="px-3 py-3 text-center text-sm text-gray-700 font-medium w-[6%]">Notify</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {tableData.map((shoot) => {
                    const badge = getStatusBadge(shoot.status);
                    const shootCount = (shoot as any).shootCount || 1;
                    const isGrouped = shootCount > 1;
                    
                    return (
                      <tr key={shoot.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-gray-900">{shoot.name}</span>
                            <ShootIpChip ip={shoot.ip} />
                            {isGrouped && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs bg-blue-100 text-blue-700 font-medium">
                                +{shootCount - 1} more
                              </span>
                            )}
                          </div>
                          <div className="text-sm text-gray-500">{shoot.location}</div>
                        </td>
                        {selectedFilter === 'approvals_pending' && (
                          <td className="px-6 py-4 text-gray-600">Gopala Media</td>
                        )}
                        <td className="px-6 py-4 text-gray-600">{shoot.date}</td>
                        {selectedFilter === 'approvals_pending' && (
                          <td className="px-6 py-4 text-gray-900">
                            ₹{shoot.vendorQuote?.amount.toLocaleString()}
                          </td>
                        )}
                        <td className="px-6 py-4">
                          <span 
                            className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap"
                            style={{ backgroundColor: badge.bg, color: badge.color }}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center">
                            {getActionButton(shoot)}
                          </div>
                        </td>
                        {isAdmin && (
                          <td className="px-3 py-4 text-center">
                            {canEditRow(shoot as ShootRow) ? (
                              <button
                                onClick={() => onEditShoot!(shoot.id)}
                                className="px-3 py-1.5 rounded-lg border border-gray-300 text-gray-600 hover:bg-gray-100 transition-colors flex items-center gap-1 text-sm whitespace-nowrap mx-auto"
                                title="Edit shoot (Admin only)"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Edit
                              </button>
                            ) : null}
                          </td>
                        )}
                        {isAdmin && (
                          <td className="px-3 py-4 text-center relative">
                            <div ref={notifyOpenFor === shoot.id ? notifyRef : undefined} className="relative inline-block">
                              <button
                                onClick={() => {
                                  setNotifyOpenFor(notifyOpenFor === shoot.id ? null : shoot.id);
                                  setNotifyInput('');
                                }}
                                title="Quick Notify via Slack"
                                className="p-2 rounded-lg hover:bg-blue-50 transition-colors"
                                style={{ color: notifyOpenFor === shoot.id ? '#2D60FF' : '#9CA3AF' }}
                              >
                                <Bell className="w-4 h-4" />
                              </button>

                              {/* Dropdown */}
                              {notifyOpenFor === shoot.id && (
                                <div
                                  className="absolute right-0 top-9 z-50 bg-white rounded-xl shadow-xl border border-gray-200 p-3"
                                  style={{ width: '230px' }}
                                >
                                  <p className="text-xs font-semibold text-gray-600 mb-2">Notify via Slack</p>

                                  {slackWebhook ? (
                                    <>
                                      {/* Configured members */}
                                      {slackMembers.length > 0 && (
                                        <div className="space-y-1 mb-2">
                                          {slackMembers.map(m => {
                                            const key = `${shoot.id}:${m.name}`;
                                            const st = notifyStatus[key] || 'idle';
                                            return (
                                              <button
                                                key={m.name}
                                                disabled={st === 'sending'}
                                                onClick={() => sendQuickNotify(shoot, m.name, m.slack_id)}
                                                className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm hover:bg-blue-50 transition-colors"
                                                style={{ border: '1px solid #E5E7EB' }}
                                              >
                                                <span className="font-medium text-gray-800">@{m.name}</span>
                                                {st === 'sending' && <Loader className="w-3.5 h-3.5 text-blue-400 animate-spin" />}
                                                {st === 'sent' && <span className="text-xs text-green-600 font-medium">✓ Sent</span>}
                                                {st === 'error' && <span className="text-xs text-red-500 font-medium">✗ Failed</span>}
                                                {st === 'idle' && <Send className="w-3.5 h-3.5 text-gray-400" />}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}

                                      {/* Manual input */}
                                      <div className="flex gap-1.5 mt-1">
                                        <input
                                          type="text"
                                          value={notifyInput}
                                          onChange={e => setNotifyInput(e.target.value)}
                                          onKeyDown={e => {
                                            if (e.key === 'Enter' && notifyInput.trim()) {
                                              sendQuickNotify(shoot, notifyInput.trim());
                                              setNotifyInput('');
                                            }
                                          }}
                                          placeholder="Type name / ID…"
                                          className="flex-1 px-2 py-1.5 text-xs border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-400"
                                        />
                                        <button
                                          disabled={!notifyInput.trim()}
                                          onClick={() => { sendQuickNotify(shoot, notifyInput.trim()); setNotifyInput(''); }}
                                          className="px-2 py-1.5 rounded-lg text-white text-xs disabled:opacity-40"
                                          style={{ backgroundColor: '#2D60FF' }}
                                        >
                                          <Send className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </>
                                  ) : (
                                    <p className="text-xs text-gray-400 text-center py-2">
                                      Configure Slack webhook in<br />Slack Integration settings first.
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {tableData.length === 0 && (
                <div className="text-center py-12 text-gray-500">
                  No shoots in this category.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

    </div>
  );
}
