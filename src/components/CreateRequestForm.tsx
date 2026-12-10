import React, { useState, useEffect, useRef } from 'react';
import { X, ChevronDown, Search, Plus, Camera, Trash2, Check, Aperture, Sun, Mic, Video, Clapperboard, Package, Truck, Users, Lightbulb, Monitor, HardDrive, Headphones, Radio, Zap, CheckCircle, AlertTriangle, AlertOctagon, Copy, Lock } from 'lucide-react';
import type { CatalogItem } from './EquipmentCatalogManager';
import { IP_PRESET_OPTIONS, resolveShootIpFromForm, type IpPreset } from '../lib/shootIp';
import { getShootDayCount } from '../lib/shootDays';
import { apiUrl } from '../lib/api';

function getTodayIsoIst(): string {
  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const modalDateInputStyle: React.CSSProperties = {
  height: 42,
  width: '100%',
  padding: '0 12px',
  fontSize: 14,
  border: '1px solid #E2E8F0',
  borderRadius: 8,
  background: '#FFFFFF',
  boxSizing: 'border-box',
};

const modalDateInputDisabledStyle: React.CSSProperties = {
  ...modalDateInputStyle,
  background: '#F8FAFC',
  color: '#94A3B8',
  cursor: 'not-allowed',
};

interface CartItem extends CatalogItem {
  quantity: number;
}

interface ShootData {
  id: string;
  shootName: string;
  ipChoice: IpPreset | '';
  ipCustom: string;
  location: string;
  callTime: string;
  /** YYYY-MM-DD for <input type="date"> and API submit */
  startDate: string;
  endDate: string;
  cart: CartItem[];
}

interface CreateRequestFormProps {
  onClose: () => void;
  onSubmit: (requestData: any) => void | Promise<void>;
  catalogItems: CatalogItem[];
  onAddCatalogItem?: (item: CatalogItem) => void;
}

export function CreateRequestForm({ onClose, onSubmit, catalogItems, onAddCatalogItem }: CreateRequestFormProps) {
  const todayIsoIst = getTodayIsoIst();

  // Shared fields
  const [requestorName, setRequestorName] = useState('');
  const [approvalEmails, setApprovalEmails] = useState<string[]>([]);
  const [emailInput, setEmailInput] = useState('');

  // Slack notify mentions — loaded from Slack Integration Settings
  const [slackNotifyNames, setSlackNotifyNames] = useState<string[]>([]);
  const [slackNameInput, setSlackNameInput] = useState('');
  // { label: 'Ankush Chaudhary', slack_id: 'U012AB3CD' }
  const [slackConfiguredMembers, setSlackConfiguredMembers] = useState<{ label: string; slack_id: string }[]>([]);

  // Separate "Tag for Approval" — only sent when quote arrives from vendor
  const [approvalTagName, setApprovalTagName] = useState('');    // single person
  const [approvalTagInput, setApprovalTagInput] = useState('');
  // Approval reviewer members loaded from Slack Settings "Approval Reviewer" section
  const [slackApprovalConfiguredMembers, setSlackApprovalConfiguredMembers] = useState<{ label: string; slack_id: string }[]>([]);

  useEffect(() => {
    // Load configured Slack mentions from backend settings
    fetch(apiUrl('/api/slack/settings'))
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.mentions?.length) {
          setSlackConfiguredMembers(data.mentions.filter((m: any) => m.label));
        }
        // approvalMentions is packed inside notifications by saveSlackSettings
        const approvalMentions: { label: string; slack_id: string }[] =
          data?.notifications?.approvalMentions || [];
        if (approvalMentions.length) {
          setSlackApprovalConfiguredMembers(approvalMentions.filter((m: any) => m.label));
        }
      })
      .catch(() => { /* ignore — non-critical */ });
  }, []);
  
  // Add New Equipment Modal state
  const [showAddEquipmentModal, setShowAddEquipmentModal] = useState(false);
  const [newEquipment, setNewEquipment] = useState({
    name: '',
    category: 'Camera',
    dailyRate: 0,
    customCategory: ''
  });
  const equipmentCategories = ['Camera', 'Lens', 'Light', 'Tripod', 'Audio', 'Small Equipments', 'Extra', 'Assistant', 'Gaffer', 'Transport', 'Other'];
  
  // Multi-shoot support
  const [shoots, setShoots] = useState<ShootData[]>([
    {
      id: '1',
      shootName: '',
      ipChoice: '',
      ipCustom: '',
      location: '',
      callTime: '',
      startDate: '',
      endDate: '',
      cart: []
    }
  ]);
  const [activeShootIndex, setActiveShootIndex] = useState(0);
  const [highlightMissingFields, setHighlightMissingFields] = useState(false);
  const locationInputRef = useRef<HTMLInputElement>(null);

  // Search and category states
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  
  // Time input states
  const [timeHour, setTimeHour] = useState('');
  const [timeMinute, setTimeMinute] = useState('');
  const [timePeriod, setTimePeriod] = useState<'AM' | 'PM'>('AM');

  // Parse and populate time inputs when switching shoots
  useEffect(() => {
    const callTime = shoots[activeShootIndex].callTime;
    if (callTime) {
      const match = callTime.match(/(\d+):(\d+)\s*(AM|PM)/i);
      if (match) {
        setTimeHour(match[1]);
        setTimeMinute(match[2]);
        setTimePeriod(match[3].toUpperCase() as 'AM' | 'PM');
      }
    } else {
      // Clear time inputs if no call time
      setTimeHour('');
      setTimeMinute('');
      setTimePeriod('AM');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeShootIndex]);
  
  // Prevent double submission
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Update callTime when time inputs change (debounced to avoid loops)
  useEffect(() => {
    if (timeHour && timeMinute) {
      const hour = parseInt(timeHour);
      const minute = parseInt(timeMinute);
      if (hour >= 1 && hour <= 12 && minute >= 0 && minute <= 59) {
        const formattedTime = `${hour}:${minute.toString().padStart(2, '0')} ${timePeriod}`;
        // Only update if different to avoid loops
        const currentCallTime = shoots[activeShootIndex].callTime;
        if (currentCallTime !== formattedTime) {
          const timeoutId = setTimeout(() => {
            setShoots((prevShoots) =>
              prevShoots.map((shoot, idx) =>
                idx === activeShootIndex
                  ? { ...shoot, callTime: formattedTime }
                  : shoot,
              ),
            );
          }, 100);
          return () => clearTimeout(timeoutId);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeHour, timeMinute, timePeriod, activeShootIndex]);

  // Get current active shoot
  const activeShoot = shoots[activeShootIndex];

  // Get unique categories from catalog
  const categories = Array.from(new Set(catalogItems.map(item => item.category))).sort();

  // Toggle category expansion
  const toggleCategory = (category: string) => {
    setExpandedCategories(prev => {
      const newSet = new Set(prev);
      if (newSet.has(category)) {
        newSet.delete(category);
      } else {
        newSet.add(category);
      }
      return newSet;
    });
  };

  // Auto-expand categories that have matching items when searching
  useEffect(() => {
    if (searchQuery.trim().length >= 2) {
      const matchingCategories = new Set<string>();
      catalogItems.forEach(item => {
        if (
          item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          item.category.toLowerCase().includes(searchQuery.toLowerCase())
        ) {
          matchingCategories.add(item.category);
        }
      });
      setExpandedCategories(matchingCategories);
    } else if (searchQuery.trim().length === 0) {
      setExpandedCategories(new Set());
    }
  }, [searchQuery, catalogItems]);

  // Update active shoot data
  const updateActiveShoot = (field: keyof ShootData, value: any) => {
    setShoots(prev => prev.map((shoot, idx) => 
      idx === activeShootIndex ? { ...shoot, [field]: value } : shoot
    ));
  };

  // Add new shoot - copies dates from first shoot (same day shoots)
  const addShoot = () => {
    const firstShoot = shoots[0];
    const newShoot: ShootData = {
      id: Date.now().toString(),
      shootName: '',
      ipChoice: '',
      ipCustom: '',
      location: '',
      callTime: '',
      // Copy dates from first shoot - multi-shoots are for same day
      startDate: firstShoot.startDate,
      endDate: firstShoot.endDate,
      cart: []
    };
    setShoots([...shoots, newShoot]);
    setActiveShootIndex(shoots.length);
  };

  // Check if dates should be locked (for shoots other than the first one)
  const areDatesLocked = activeShootIndex > 0 && shoots.length > 1;

  // Sync dates from first shoot to all other shoots when first shoot's dates change
  useEffect(() => {
    if (shoots.length > 1) {
      const firstShoot = shoots[0];
      const needsUpdate = shoots.some((shoot, index) => {
        if (index === 0) return false;
        const startDiff = shoot.startDate !== firstShoot.startDate;
        const endDiff = shoot.endDate !== firstShoot.endDate;
        return startDiff || endDiff;
      });

      if (needsUpdate) {
        setShoots(prev => prev.map((shoot, index) => {
          if (index === 0) return shoot;
          return {
            ...shoot,
            startDate: firstShoot.startDate,
            endDate: firstShoot.endDate,
          };
        }));
      }
    }
  }, [shoots[0]?.startDate, shoots[0]?.endDate, shoots.length]);

  const setActiveStartDate = (value: string) => {
    setShoots((prev) =>
      prev.map((shoot, idx) => {
        if (idx !== activeShootIndex) return shoot;
        const next = { ...shoot, startDate: value };
        if (next.endDate && value && next.endDate < value) {
          next.endDate = '';
        }
        return next;
      }),
    );
  };

  // Remove shoot
  const removeShoot = (index: number) => {
    if (shoots.length <= 1) return;
    const newShoots = shoots.filter((_, idx) => idx !== index);
    setShoots(newShoots);
    if (activeShootIndex >= newShoots.length) {
      setActiveShootIndex(newShoots.length - 1);
    } else if (activeShootIndex > index) {
      setActiveShootIndex(activeShootIndex - 1);
    }
  };

  // Copy equipment from another shoot
  const copyEquipmentFrom = (fromIndex: number) => {
    const sourceCart = shoots[fromIndex].cart;
    updateActiveShoot('cart', [...sourceCart]);
  };

  // Cart operations for active shoot
  const addToCart = (item: CatalogItem) => {
    const currentCart = activeShoot.cart;
    const existing = currentCart.find(c => c.id === item.id);
    if (existing) {
      updateActiveShoot('cart', currentCart.map(c => c.id === item.id ? { ...c, quantity: c.quantity + 1 } : c));
    } else {
      updateActiveShoot('cart', [...currentCart, { ...item, quantity: 1 }]);
    }
  };

  const removeFromCart = (itemId: string) => {
    updateActiveShoot('cart', activeShoot.cart.filter(c => c.id !== itemId));
  };

  const decreaseQuantity = (itemId: string) => {
    const item = activeShoot.cart.find(c => c.id === itemId);
    if (item && item.quantity > 1) {
      updateActiveShoot('cart', activeShoot.cart.map(c => c.id === itemId ? { ...c, quantity: c.quantity - 1 } : c));
    } else {
      removeFromCart(itemId);
    }
  };

  const getCartQuantity = (itemId: string) => {
    const item = activeShoot.cart.find(c => c.id === itemId);
    return item ? item.quantity : 0;
  };
  
  // Handle adding new equipment to catalog and cart
  const handleAddNewEquipment = () => {
    if (!newEquipment.name.trim() || newEquipment.dailyRate <= 0) {
      return;
    }
    
    const finalCategory = newEquipment.category === 'Other' && newEquipment.customCategory.trim() 
      ? newEquipment.customCategory.trim() 
      : newEquipment.category;
    
    const newItem: CatalogItem = {
      id: `new-${Date.now()}`,
      name: newEquipment.name.trim(),
      category: finalCategory,
      dailyRate: newEquipment.dailyRate,
      available: true
    };
    
    // Add to catalog via callback
    if (onAddCatalogItem) {
      onAddCatalogItem(newItem);
    }
    
    // Add to current shoot's cart
    updateActiveShoot('cart', [...activeShoot.cart, { ...newItem, quantity: 1 }]);
    
    // Reset form and close modal
    setNewEquipment({ name: '', category: 'Camera', dailyRate: 0, customCategory: '' });
    setShowAddEquipmentModal(false);
  };

  const calculateDays = (shoot: ShootData) =>
    getShootDayCount({
      dateRange:
        shoot.startDate && shoot.endDate
          ? { start: shoot.startDate, end: shoot.endDate }
          : undefined,
    });

  const calculateShootTotal = (shoot: ShootData) => {
    const days = calculateDays(shoot);
    return shoot.cart.reduce((sum, item) => sum + (item.dailyRate * item.quantity * days), 0);
  };

  const calculateGrandTotal = () => {
    return shoots.reduce((sum, shoot) => sum + calculateShootTotal(shoot), 0);
  };

  // Get budget status based on total amount
  const getBudgetStatus = (total: number) => {
    if (total <= 30000) {
      return {
        color: '#27AE60',
        bgColor: '#E8F5E9',
        label: 'In Budget',
        Icon: CheckCircle
      };
    } else if (total <= 60000) {
      return {
        color: '#F5A623',
        bgColor: '#FFF8E1',
        label: 'Slightly Over Budget',
        Icon: AlertTriangle
      };
    } else {
      return {
        color: '#E74C3C',
        bgColor: '#FFEBEE',
        label: 'Over Budget',
        Icon: AlertOctagon
      };
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Prevent double submission
    if (isSubmitting) {
      console.log('Already submitting, ignoring click');
      return;
    }
    
    console.log('Starting submission...');
    setIsSubmitting(true);
    
    try {
      // Generate a unique request group ID for multi-shoot requests
      const requestGroupId = shoots.length > 1 ? `group-${Date.now()}` : undefined;
      
      commitPendingApprovalEmail();
      const parsedApprovalEmails = resolveApprovalEmailsForValidation();
      
      console.log('📧 Form submission - Approval emails:', parsedApprovalEmails);
      console.log('   Type:', Array.isArray(parsedApprovalEmails) ? 'Array' : 'String');
      console.log('   Count:', parsedApprovalEmails.length);
      
      // Submit all shoots as part of one request
      const shootsData = shoots.map(shoot => {
        return {
          shootName: shoot.shootName,
          location: shoot.location,
          callTime: shoot.callTime,
          startDate: shoot.startDate,
          endDate: shoot.endDate,
          equipment: shoot.cart.map(item => ({ ...item, expectedRate: item.dailyRate })),
          totalBudget: calculateShootTotal(shoot),
          ip: resolveShootIpFromForm(shoot.ipChoice, shoot.ipCustom),
        };
      });

      // Submit all shoots together
      const allShootsData = shootsData.map((shootData, index) => ({
        requestorName,
        ...shootData,
        shootName: shootData.shootName || `Shoot ${index + 1}`,
        approvalEmail: parsedApprovalEmails.length > 1 ? parsedApprovalEmails : parsedApprovalEmails[0],
        isMultiShoot: shoots.length > 1,
        multiShootIndex: index,
        totalShootsInRequest: shoots.length,
        requestGroupId,
        slackMentions: slackNotifyNames.map(name => {
          const configured = slackConfiguredMembers.find(m => m.label === name);
          return { label: name, slack_id: configured?.slack_id || '' };
        }),
        slackApprovalMentions: approvalTagName
          ? (() => {
              // Look up slack_id from approval-reviewer list first, then general list as fallback
              const configured =
                slackApprovalConfiguredMembers.find(m => m.label === approvalTagName) ||
                slackConfiguredMembers.find(m => m.label === approvalTagName);
              return [{ label: approvalTagName, slack_id: configured?.slack_id || '' }];
            })()
          : [],
      }));

      console.log('Submitting data:', shoots.length === 1 ? 'single shoot' : `${shoots.length} shoots`);

      // Pass all shoots as an array if multiple, or single object if one
      if (shoots.length === 1) {
        await onSubmit(allShootsData[0]);
      } else {
        // Submit as array for batch processing
        await onSubmit({ 
          isMultiShootBatch: true, 
          shoots: allShootsData,
          requestGroupId 
        });
      }
      
      console.log('Submission completed successfully');
    } catch (error: any) {
      console.error('Error submitting request:', error);
      console.error('Error details:', error.message, error.stack);
      alert(`Error submitting request: ${error.message || 'Unknown error'}. Please check console for details.`);
      // Reset submitting state on error so user can retry
      setIsSubmitting(false);
    }
  };

  // Filter equipment based on search
  const filteredEquipment = catalogItems.filter(item =>
    searchQuery.trim() === '' ||
    item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    item.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Group filtered equipment by category
  const groupedEquipment = filteredEquipment.reduce((acc, item) => {
    if (!acc[item.category]) {
      acc[item.category] = [];
    }
    acc[item.category].push(item);
    return acc;
  }, {} as Record<string, CatalogItem[]>);

  // Get count of items in cart per category
  const getCartCountForCategory = (category: string) => {
    return activeShoot.cart.filter(c => c.category === category).length;
  };

  // Get icon for category
  const getCategoryIcon = (category: string) => {
    const categoryLower = category.toLowerCase();
    if (categoryLower.includes('camera')) return Camera;
    if (categoryLower.includes('lens')) return Aperture;
    if (categoryLower.includes('light')) return Lightbulb;
    if (categoryLower.includes('sound') || categoryLower.includes('audio')) return Headphones;
    if (categoryLower.includes('grip') || categoryLower.includes('support')) return Clapperboard;
    if (categoryLower.includes('monitor')) return Monitor;
    if (categoryLower.includes('power') || categoryLower.includes('battery')) return Zap;
    if (categoryLower.includes('transport')) return Truck;
    if (categoryLower.includes('assistant') || categoryLower.includes('crew') || categoryLower.includes('gaffer')) return Users;
    if (categoryLower.includes('extra') || categoryLower.includes('accessory')) return Package;
    return Camera;
  };

  const getCategoryColor = (category: string) => {
    const categoryLower = category.toLowerCase();
    if (categoryLower.includes('camera')) return { bg: '#EFF6FF', text: '#2563EB' };
    if (categoryLower.includes('lens')) return { bg: '#F3E8FF', text: '#7C3AED' };
    if (categoryLower.includes('light')) return { bg: '#FEF3C7', text: '#D97706' };
    if (categoryLower.includes('sound') || categoryLower.includes('audio')) return { bg: '#ECFDF5', text: '#059669' };
    if (categoryLower.includes('grip') || categoryLower.includes('support')) return { bg: '#FEE2E2', text: '#DC2626' };
    if (categoryLower.includes('monitor')) return { bg: '#E0E7FF', text: '#4F46E5' };
    if (categoryLower.includes('power') || categoryLower.includes('battery')) return { bg: '#FEF9C3', text: '#CA8A04' };
    if (categoryLower.includes('transport')) return { bg: '#FFEDD5', text: '#EA580C' };
    if (categoryLower.includes('assistant') || categoryLower.includes('crew') || categoryLower.includes('gaffer')) return { bg: '#FCE7F3', text: '#DB2777' };
    if (categoryLower.includes('extra') || categoryLower.includes('accessory')) return { bg: '#F1F5F9', text: '#475569' };
    return { bg: '#F3F4F6', text: '#6B7280' };
  };

  const getSelectionSummary = () => {
    const cart = activeShoot.cart;
    if (cart.length === 0) return 'No items selected';
    if (cart.length === 1) return `1 Item Selected (${cart[0].name})`;
    if (cart.length === 2) return `2 Items Selected (${cart[0].name}, ${cart[1].name})`;
    return `${cart.length} Items Selected (${cart[0].name}, ${cart[1].name.split(' ')[0]}...)`;
  };

  // Email chip management
  const isValidEmail = (email: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  const addEmailChip = (email: string) => {
    const trimmedEmail = email.trim();
    if (
      trimmedEmail &&
      isValidEmail(trimmedEmail) &&
      !approvalEmails.includes(trimmedEmail)
    ) {
      setApprovalEmails([...approvalEmails, trimmedEmail]);
      setEmailInput('');
    }
  };

  const removeEmailChip = (emailToRemove: string) => {
    setApprovalEmails(approvalEmails.filter(email => email !== emailToRemove));
  };

  const handleEmailInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addEmailChip(emailInput);
    } else if (e.key === 'Backspace' && emailInput === '' && approvalEmails.length > 0) {
      // Remove last chip when backspace is pressed on empty input
      removeEmailChip(approvalEmails[approvalEmails.length - 1]);
    }
  };

  const handleEmailInputBlur = () => {
    if (emailInput.trim()) {
      addEmailChip(emailInput);
    }
  };

  // Handle time input changes
  const handleHourChange = (value: string) => {
    const num = value.replace(/\D/g, '');
    if (num === '' || (parseInt(num) >= 1 && parseInt(num) <= 12)) {
      setTimeHour(num);
    }
  };

  const handleMinuteChange = (value: string) => {
    const num = value.replace(/\D/g, '');
    if (num === '' || (parseInt(num) >= 0 && parseInt(num) <= 59)) {
      setTimeMinute(num);
    }
  };

  const resolveApprovalEmailsForValidation = (): string[] => {
    const emails = [...approvalEmails];
    const pending = emailInput.trim();
    if (pending && isValidEmail(pending) && !emails.includes(pending)) {
      emails.push(pending);
    }
    return emails;
  };

  const collectFormValidationErrors = (): string[] => {
    const errors: string[] = [];
    if (!requestorName.trim()) {
      errors.push('Requestor Name');
    }

    const pending = emailInput.trim();
    const emailsForCheck = resolveApprovalEmailsForValidation();
    if (emailsForCheck.length === 0) {
      if (pending && !isValidEmail(pending)) {
        errors.push('Approval Email (use a valid address, then press Enter)');
      } else {
        errors.push('At least one Approval Email (type address and press Enter)');
      }
    }

    shoots.forEach((shoot, index) => {
      const label = shoots.length > 1 ? `Shoot ${index + 1} — ` : '';
      if (!shoot.shootName.trim()) errors.push(`${label}Shoot Name`);
      if (!shoot.ipChoice) errors.push(`${label}IP / Channel`);
      if (shoot.ipChoice === 'Other' && !shoot.ipCustom.trim()) {
        errors.push(`${label}Specify IP (Other)`);
      }
      if (!shoot.location.trim()) errors.push(`${label}Location`);
      if (!shoot.startDate) errors.push(`${label}Start Date`);
      if (!shoot.endDate) errors.push(`${label}End Date`);
      if (shoot.cart.length === 0) errors.push(`${label}At least one equipment item`);
    });

    return errors;
  };

  const isFormValid = () => collectFormValidationErrors().length === 0;

  const commitPendingApprovalEmail = () => {
    const pending = emailInput.trim();
    if (pending && isValidEmail(pending)) {
      addEmailChip(pending);
    }
  };

  const focusFirstMissingField = (errors: string[]) => {
    const first = errors[0] || '';
    if (first.includes('Location')) {
      locationInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      locationInputRef.current?.focus();
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div 
        className="bg-white w-full flex flex-col overflow-hidden"
        style={{
          boxShadow: '0 25px 80px rgba(0,0,0,0.3)',
          maxWidth: 1200,
          maxHeight: '90vh',
          borderRadius: 16,
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between bg-white flex-shrink-0"
          style={{ padding: '20px 24px', borderBottom: '1px solid #E2E8F0' }}
        >
          <div>
            <h2 className="text-xl text-gray-900">Create New Request</h2>
            <p className="text-sm text-gray-500 mt-0.5">
              {shoots.length === 1 ? 'Single shoot request' : `${shoots.length} shoots in this request`}
            </p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Body — two scroll columns */}
        <div
          className="flex-1 min-h-0 bg-white"
          style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', height: '100%', minHeight: 0 }}
        >
          {/* Left — request details */}
          <div
            className="min-h-0 min-w-0 overflow-y-auto overflow-x-hidden box-border flex flex-col"
            style={{ padding: 24, gap: 18 }}
          >
            {/* Shared Fields Section */}
            <div className="w-full box-border bg-gray-50 rounded-xl p-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Requestor Name</label>
                <input
                  type="text"
                  value={requestorName}
                  onChange={(e) => setRequestorName(e.target.value)}
                    placeholder="Your name"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">
                    Approval Email(s)
                    <span className="text-red-500"> *</span>
                    <span className="text-gray-400 ml-1">(Press Enter to add)</span>
                  </label>
                  <div className="w-full min-h-[42px] max-h-[120px] overflow-y-auto px-3 py-1.5 border border-gray-300 rounded-lg focus-within:ring-2 focus-within:ring-blue-500 text-sm flex flex-wrap gap-1.5 items-center">
                    {approvalEmails.map((email, index) => (
                      <div
                        key={index}
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs flex-shrink-0 max-w-full ${
                          isValidEmail(email)
                            ? 'bg-blue-100 text-blue-700 border border-blue-300'
                            : 'bg-red-100 text-red-700 border border-red-300'
                        }`}
                      >
                        <span className="truncate max-w-[200px]">{email}</span>
                        <button
                          type="button"
                          onClick={() => removeEmailChip(email)}
                          className="hover:bg-black hover:bg-opacity-10 rounded-full p-0.5 flex-shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    <input
                      type="text"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      onKeyDown={handleEmailInputKeyDown}
                      onBlur={handleEmailInputBlur}
                      placeholder={approvalEmails.length === 0 ? "Type email and press Enter" : ""}
                      className="flex-1 min-w-[140px] outline-none bg-transparent"
                    />
                  </div>
                </div>
              </div>

              {/* Slack Notify row */}
              <div className="mt-3">
                <label className="block text-xs text-gray-500 mb-1 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-yellow-500" />
                  Notify on Slack
                  {slackConfiguredMembers.length > 0
                    ? <span className="text-gray-400 ml-1">({slackConfiguredMembers.length} configured)</span>
                    : <span className="text-gray-400 ml-1">(type a name & press Enter)</span>}
                </label>

                {/* Configured Slack members — quick-pick buttons */}
                {slackConfiguredMembers.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {slackConfiguredMembers.map(m => {
                      const selected = slackNotifyNames.includes(m.label);
                      return (
                        <button
                          key={m.label}
                          type="button"
                          onClick={() => {
                            if (selected) {
                              setSlackNotifyNames(p => p.filter(n => n !== m.label));
                            } else {
                              setSlackNotifyNames(p => [...p, m.label]);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${
                            selected
                              ? 'bg-yellow-400 text-yellow-900 border-yellow-500'
                              : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-yellow-50 hover:border-yellow-300'
                          }`}
                        >
                          {selected ? '✓ ' : '+ '}@{m.label}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {/* Selected chips + manual input */}
                <div className="w-full min-h-[38px] px-3 py-1.5 border border-gray-300 rounded-lg focus-within:ring-2 focus-within:ring-yellow-400 text-sm flex flex-wrap gap-1.5 items-center bg-white">
                  {slackNotifyNames.map((name, i) => (
                    <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs bg-yellow-100 text-yellow-800 border border-yellow-300">
                      @{name}
                      <button type="button" onClick={() => setSlackNotifyNames(p => p.filter((_, idx) => idx !== i))} className="hover:bg-yellow-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={slackNameInput}
                    onChange={e => setSlackNameInput(e.target.value)}
                    onKeyDown={e => {
                      if ((e.key === 'Enter' || e.key === ',') && slackNameInput.trim()) {
                        e.preventDefault();
                        const name = slackNameInput.trim().replace(/^@/, '');
                        if (name && !slackNotifyNames.includes(name)) setSlackNotifyNames(p => [...p, name]);
                        setSlackNameInput('');
                      } else if (e.key === 'Backspace' && slackNameInput === '' && slackNotifyNames.length > 0) {
                        setSlackNotifyNames(p => p.slice(0, -1));
                      }
                    }}
                    placeholder={slackNotifyNames.length === 0 ? 'Or type a name & press Enter' : ''}
                    className="flex-1 min-w-[120px] outline-none bg-transparent text-sm"
                  />
                </div>
              </div>

              {/* Tag for Approval — separate person notified only when vendor quote arrives */}
              <div className="mt-3">
                <label className="block text-xs text-gray-500 mb-1 flex items-center gap-1">
                  <span className="text-orange-500 font-bold text-xs">✓</span>
                  Tag for Approval
                  <span className="text-gray-400 ml-1">(notified when quote is received)</span>
                </label>

                {/* Quick-pick: only show Approval Reviewer(s) from Slack Settings */}
                {slackApprovalConfiguredMembers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {slackApprovalConfiguredMembers.map(m => {
                      const selected = approvalTagName === m.label;
                      return (
                        <button
                          key={m.label}
                          type="button"
                          onClick={() => setApprovalTagName(selected ? '' : m.label)}
                          className={`px-2.5 py-1 rounded-full text-xs font-medium border transition-all ${
                            selected
                              ? 'bg-orange-400 text-white border-orange-500'
                              : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-orange-50 hover:border-orange-300'
                          }`}
                        >
                          {selected ? '✓ ' : '+ '}@{m.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                {slackApprovalConfiguredMembers.length === 0 && (
                  <p className="text-xs text-orange-400 mb-2">
                    No approval reviewer set — add one in Slack Integration → Approval Reviewer
                  </p>
                )}

                {/* Manual input / selected chip */}
                <div className="w-full min-h-[38px] px-3 py-1.5 border border-orange-200 rounded-lg focus-within:ring-2 focus-within:ring-orange-300 text-sm flex flex-wrap gap-1.5 items-center bg-white">
                  {approvalTagName ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs bg-orange-100 text-orange-800 border border-orange-300">
                      @{approvalTagName}
                      <button type="button" onClick={() => setApprovalTagName('')} className="hover:bg-orange-200 rounded-full p-0.5">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ) : (
                    <input
                      type="text"
                      value={approvalTagInput}
                      onChange={e => setApprovalTagInput(e.target.value)}
                      onKeyDown={e => {
                        if ((e.key === 'Enter' || e.key === ',') && approvalTagInput.trim()) {
                          e.preventDefault();
                          setApprovalTagName(approvalTagInput.trim().replace(/^@/, ''));
                          setApprovalTagInput('');
                        }
                      }}
                      placeholder="Type approver name & press Enter"
                      className="flex-1 min-w-[160px] outline-none bg-transparent text-sm"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Shoot tabs — in document flow; sticky keeps visible while scrolling */}
            <div
              className="w-full box-border static"
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 8,
                marginBottom: 18,
                position: 'sticky',
                top: 0,
                zIndex: 5,
                background: '#ffffff',
                paddingBottom: 4,
              }}
            >
              {shoots.map((shoot, index) => (
                <div key={shoot.id} className="flex items-start gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveShootIndex(index)}
                    style={{
                      padding: '10px 16px',
                      borderRadius: 8,
                      border: 'none',
                      cursor: 'pointer',
                      background: activeShootIndex === index ? '#EFF6FF' : 'transparent',
                      color: activeShootIndex === index ? '#2563EB' : '#64748B',
                      textAlign: 'left',
                    }}
                  >
                    <div className="text-sm font-medium leading-tight">
                      {shoot.shootName
                        ? shoot.shootName.length > 18
                          ? `${shoot.shootName.substring(0, 18)}…`
                          : shoot.shootName
                        : `Shoot ${index + 1}`}
                    </div>
                    <div className="text-xs mt-1 font-medium">
                      ₹{calculateShootTotal(shoot).toLocaleString()}
                    </div>
                  </button>
                  {shoots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeShoot(index)}
                      className="mt-2 p-1 rounded hover:bg-red-50 transition-colors"
                      title="Remove shoot"
                    >
                      <X className="w-4 h-4 text-red-500" />
                    </button>
                  )}
                </div>
              ))}
              <button
                type="button"
                onClick={addShoot}
                className="flex items-center gap-1 text-sm font-medium text-green-600 hover:text-green-700"
                style={{ padding: '10px 16px', borderRadius: 8 }}
              >
                <Plus className="w-4 h-4" />
                Add Shoot
              </button>
            </div>

            {shoots.length > 1 && (
              <div className="w-full box-border flex flex-wrap items-center gap-2 -mt-2">
                <span className="text-xs text-gray-500">Copy equipment from:</span>
                {shoots.map((shoot, index) =>
                  index !== activeShootIndex && shoot.cart.length > 0 ? (
                    <button
                      key={shoot.id}
                      type="button"
                      onClick={() => copyEquipmentFrom(index)}
                      className="text-xs px-2 py-1 rounded bg-gray-100 text-gray-600 hover:bg-gray-200 flex items-center gap-1"
                    >
                      <Copy className="w-3 h-3" />
                      Shoot {index + 1}
                    </button>
                  ) : null
                )}
              </div>
            )}

            <div
              className="w-full box-border flex flex-col"
              style={{ gap: 18, borderTop: '1px solid #E2E8F0', paddingTop: 18 }}
            >
              <div className="w-full box-border">
                  <label className="block text-xs text-gray-500 mb-1">Shoot Name</label>
                <input
                  type="text"
                    value={activeShoot.shootName}
                    onChange={(e) => updateActiveShoot('shootName', e.target.value)}
                  placeholder="e.g., Diwali Ad Campaign"
                    className="w-full box-border px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div
                className="w-full box-border"
                style={{
                  display: 'grid',
                  gridTemplateColumns: activeShoot.ipChoice === 'Other' ? '1fr 1fr' : '1fr',
                  gap: 16,
                }}
              >
                <div className="w-full box-border min-w-0">
                  <label className="block text-xs text-gray-500 mb-1">IP / Channel</label>
                  <select
                    value={activeShoot.ipChoice}
                    onChange={(e) => updateActiveShoot('ipChoice', e.target.value as IpPreset | '')}
                    className="w-full box-border px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    required
                  >
                    <option value="">Select IP…</option>
                    {IP_PRESET_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                {activeShoot.ipChoice === 'Other' && (
                  <div className="w-full box-border min-w-0">
                    <label className="block text-xs text-gray-500 mb-1">Specify IP</label>
                    <input
                      type="text"
                      value={activeShoot.ipCustom}
                      onChange={(e) => updateActiveShoot('ipCustom', e.target.value)}
                      placeholder="Enter channel name"
                      className="w-full box-border px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                )}
              </div>

              <div className="w-full box-border">
                <label className="block text-xs text-gray-500 mb-1">
                  Location <span className="text-red-500">*</span>
                </label>
                <input
                  ref={locationInputRef}
                  type="text"
                  value={activeShoot.location}
                  onChange={(e) => {
                    updateActiveShoot('location', e.target.value);
                    if (e.target.value.trim()) {
                      setHighlightMissingFields(false);
                    }
                  }}
                  placeholder="e.g., Studio 5, Mumbai"
                  className="w-full box-border px-3 py-2.5 border rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  style={{
                    borderColor:
                      highlightMissingFields && !activeShoot.location.trim()
                        ? '#DC2626'
                        : '#D1D5DB',
                  }}
                />
                {highlightMissingFields && !activeShoot.location.trim() && (
                  <p className="text-xs text-red-600 mt-1">Location is required.</p>
                )}
              </div>

              {/* Call Time - Manual Input */}
              <div className="w-full box-border">
                <label className="block text-xs text-gray-500 mb-1">Call Time</label>
                <div className="flex flex-nowrap items-center gap-2 w-full box-border">
                  <input
                    type="text"
                    value={timeHour}
                    onChange={(e) => handleHourChange(e.target.value)}
                    placeholder="HH"
                    maxLength={2}
                    className="w-16 px-3 py-2.5 border border-gray-300 rounded-lg text-center focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <span className="text-gray-400 font-bold">:</span>
                  <input
                    type="text"
                    value={timeMinute}
                    onChange={(e) => handleMinuteChange(e.target.value)}
                    placeholder="MM"
                    maxLength={2}
                    className="w-16 px-3 py-2.5 border border-gray-300 rounded-lg text-center focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <select
                    value={timePeriod}
                    onChange={(e) => setTimePeriod(e.target.value as 'AM' | 'PM')}
                    className="px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="AM">AM</option>
                    <option value="PM">PM</option>
                  </select>
                </div>
              </div>

              {areDatesLocked && (
                <div className="w-full box-border p-3 bg-blue-50 border border-blue-200 rounded-lg flex items-center gap-2">
                  <Lock className="w-4 h-4 text-blue-600 flex-shrink-0" />
                  <span className="text-sm text-blue-700">
                    Dates are locked to match Shoot 1 (same day shoots)
                  </span>
                </div>
              )}

              <div
                className="w-full box-border"
                style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}
              >
                <div className="w-full box-border min-w-0">
                  <label className="block text-xs text-gray-500 mb-1">
                    Start Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={activeShoot.startDate}
                    min={todayIsoIst}
                    disabled={areDatesLocked}
                    onChange={(e) => setActiveStartDate(e.target.value)}
                    style={areDatesLocked ? modalDateInputDisabledStyle : modalDateInputStyle}
                    onFocus={(e) => {
                      if (!areDatesLocked) e.currentTarget.style.borderColor = '#2563EB';
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.borderColor = '#E2E8F0';
                    }}
                  />
                </div>
                <div className="w-full box-border min-w-0">
                  <label className="block text-xs text-gray-500 mb-1">
                    End Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={activeShoot.endDate}
                    min={activeShoot.startDate || todayIsoIst}
                    disabled={areDatesLocked}
                    onChange={(e) => updateActiveShoot('endDate', e.target.value)}
                    style={areDatesLocked ? modalDateInputDisabledStyle : modalDateInputStyle}
                    onFocus={(e) => {
                      if (!areDatesLocked) e.currentTarget.style.borderColor = '#2563EB';
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.borderColor = '#E2E8F0';
                    }}
                  />
                </div>
              </div>

                <div className="w-full box-border p-4 rounded-xl border border-gray-200 bg-gray-50">
                  <div className="flex items-center justify-between gap-4 w-full box-border">
                    <div className="min-w-0">
                      <div className="text-xs text-gray-500">This Shoot Total</div>
                      <div className="text-xl font-semibold" style={{ color: getBudgetStatus(calculateShootTotal(activeShoot)).color }}>
                        ₹{calculateShootTotal(activeShoot).toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-xs text-gray-500">Items</div>
                      <div className="text-lg font-medium text-gray-900">
                        {activeShoot.cart.reduce((sum, item) => sum + item.quantity, 0)}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-xs text-gray-500">Days</div>
                      <div className="text-lg font-medium text-gray-900">
                        {calculateDays(activeShoot)}
                      </div>
                    </div>
                  </div>
                </div>
            </div>
          </div>

          {/* Right — equipment */}
          <div
            className="min-h-0 min-w-0 flex flex-col bg-white box-border overflow-hidden"
            style={{ borderLeft: '1px solid #E2E8F0', padding: 24, paddingBottom: 0 }}
          >
            <div className="flex-shrink-0 box-border w-full">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-gray-900 font-medium">Select Equipment</h3>
                <span className="text-sm text-gray-500">{activeShoot.cart.length} selected</span>
              </div>
              
              {/* Search Bar */}
              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search equipment..."
                  className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              
              {/* Add New Equipment Button */}
              <button
                type="button"
                onClick={() => setShowAddEquipmentModal(true)}
                className="mt-3 w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors border border-dashed border-gray-300"
              >
                <Plus className="w-4 h-4" />
                <span className="text-sm font-medium">Add New Equipment</span>
              </button>
            </div>
            
            <div className="flex-1 min-h-0 overflow-y-auto box-border w-full" style={{ paddingTop: 16, paddingBottom: 24 }}>
                    <div className="space-y-3">
                {Object.entries(groupedEquipment).map(([category, items]) => {
                  const isExpanded = expandedCategories.has(category);
                  const cartCount = getCartCountForCategory(category);
                  const CategoryIcon = getCategoryIcon(category);
                  const categoryColor = getCategoryColor(category);
                        
                        return (
                    <div key={category} className="border border-gray-200 rounded-xl overflow-hidden">
                      {/* Category Header */}
                      <button
                        type="button"
                        onClick={() => toggleCategory(category)}
                        className="w-full px-4 py-3 flex items-center justify-between bg-white hover:bg-gray-50 transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <div 
                            className="w-8 h-8 rounded-lg flex items-center justify-center"
                            style={{ backgroundColor: categoryColor.bg }}
                          >
                            <CategoryIcon className="w-4 h-4" style={{ color: categoryColor.text }} />
                          </div>
                          <span className="font-medium text-gray-900">{category}</span>
                          <span className="text-xs text-gray-500">({items.length})</span>
                        </div>
                        <div className="flex items-center gap-3">
                          {cartCount > 0 && (
                            <span 
                              className="px-2 py-1 rounded-full text-xs font-medium"
                              style={{ backgroundColor: '#E8F5E9', color: '#27AE60' }}
                            >
                              {cartCount} selected
                            </span>
                          )}
                          <ChevronDown 
                            className={`w-5 h-5 text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} 
                          />
                            </div>
                      </button>
                      
                      {/* Category Items */}
                      {isExpanded && (
                        <div className="p-3 space-y-2 bg-white">
                          {items.map(item => {
                            const isInCart = activeShoot.cart.some(c => c.id === item.id);
                            
                            return (
                              <div
                                key={item.id}
                                className="flex items-center gap-3 p-3 border border-gray-100 rounded-lg hover:border-gray-200 transition-colors"
                              >
                            {/* Item Info */}
                            <div className="flex-1 min-w-0">
                              <div className="text-gray-900 text-sm">{item.name}</div>
                                  <div className="text-gray-500 text-xs">₹{item.dailyRate.toLocaleString()}/day</div>
                            </div>
                            
                                {/* Add/Remove Buttons with Quantity Controls */}
                            {isInCart ? (
                                  <div className="flex items-center gap-1 flex-shrink-0">
                                    {/* Decrease Button */}
                                    <button
                                      type="button"
                                      onClick={() => decreaseQuantity(item.id)}
                                      className="w-8 h-8 rounded-lg flex items-center justify-center transition-all hover:bg-gray-100"
                                      style={{ border: '1px solid #E5E7EB' }}
                                      title="Decrease quantity"
                                    >
                                      <span className="text-gray-600 text-lg font-medium">−</span>
                                    </button>
                                    
                                    {/* Quantity Display */}
                                    <div 
                                      className="w-10 h-8 rounded-lg flex items-center justify-center text-sm font-semibold"
                                  style={{ backgroundColor: '#E8F5E9', color: '#27AE60' }}
                                >
                                      {getCartQuantity(item.id)}
                                    </div>
                                    
                                    {/* Increase Button */}
                                <button
                                  type="button"
                                      onClick={() => addToCart(item)}
                                      className="w-8 h-8 rounded-lg flex items-center justify-center transition-all"
                                      style={{ backgroundColor: '#2D60FF', color: 'white' }}
                                      title="Increase quantity"
                                    >
                                      <Plus className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => addToCart(item)}
                                    className="px-3 py-1.5 rounded-lg flex items-center gap-1 text-xs transition-all flex-shrink-0"
                                style={{ backgroundColor: '#2D60FF', color: 'white' }}
                              >
                                    <Plus className="w-3 h-3" />
                                Add
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                      )}
                  </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Footer — full-width sibling of body grid */}
        <div
          className="flex-shrink-0 w-full bg-white flex items-center gap-6 flex-wrap justify-end"
          style={{ borderTop: '1px solid #E2E8F0', padding: '16px 24px' }}
        >
          {/* Grand Total with Budget Status */}
          <div className="text-right">
            {(() => {
              const total = calculateGrandTotal();
              const status = getBudgetStatus(total);
              const StatusIcon = status.Icon;
              return (
                <>
                  <div className="flex items-center justify-end gap-2 mb-1">
                    <StatusIcon className="w-4 h-4" style={{ color: status.color }} />
                    <span 
                      className="text-xs font-medium px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: status.bgColor, color: status.color }}
                    >
                      {status.label}
                    </span>
                  </div>
                  <div className="text-xs text-gray-500">
                    {shoots.length > 1 ? 'Grand Total' : 'Total'}
                  </div>
                  <div className="text-2xl font-semibold" style={{ color: status.color }}>
                    ₹{total.toLocaleString()}
            </div>
                </>
              );
            })()}
          </div>
          
          {/* Submit Button */}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              console.log('Button clicked!');
              console.log('isSubmitting:', isSubmitting);
              console.log('isFormValid():', isFormValid());
              
              if (isSubmitting) {
                console.log('Already submitting, ignoring');
                return;
              }
              
              const validationErrors = collectFormValidationErrors();
              if (validationErrors.length > 0) {
                console.log('Form is not valid', validationErrors);
                setHighlightMissingFields(true);
                focusFirstMissingField(validationErrors);
                alert(
                  `Please fix the following:\n\n${validationErrors.map((e) => `• ${e}`).join('\n')}`,
                );
                return;
              }
              setHighlightMissingFields(false);
              commitPendingApprovalEmail();
              
              console.log('Form is valid, calling handleSubmit');
              handleSubmit(e);
            }}
            disabled={isSubmitting}
            className="px-8 py-3 rounded-full text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed font-medium hover:opacity-90"
            style={{ backgroundColor: '#2D60FF' }}
          >
            {isSubmitting ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                Submitting...
              </span>
            ) : (
              shoots.length > 1 ? `Submit ${shoots.length} Shoots` : 'Submit Request'
            )}
          </button>
        </div>
      </div>
      
      {/* Add New Equipment Modal */}
      {showAddEquipmentModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60] p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-semibold text-gray-900">Add New Equipment</h3>
              <button 
                onClick={() => {
                  setShowAddEquipmentModal(false);
                  setNewEquipment({ name: '', category: 'Camera', dailyRate: 0, customCategory: '' });
                }}
                className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            
            <div className="space-y-4">
              {/* Equipment Name */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Equipment Name *</label>
                <input
                  type="text"
                  value={newEquipment.name}
                  onChange={(e) => setNewEquipment(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="e.g. Sony A7S III"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              
              {/* Category */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category *</label>
                <select
                  value={newEquipment.category}
                  onChange={(e) => setNewEquipment(prev => ({ ...prev, category: e.target.value }))}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {equipmentCategories.map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
                
                {/* Custom Category Input */}
                {newEquipment.category === 'Other' && (
                  <input
                    type="text"
                    value={newEquipment.customCategory}
                    onChange={(e) => setNewEquipment(prev => ({ ...prev, customCategory: e.target.value }))}
                    placeholder="Enter custom category name"
                    className="w-full px-4 py-3 mt-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                )}
              </div>
              
              {/* Daily Rate */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Daily Rate (₹) *</label>
                <input
                  type="number"
                  value={newEquipment.dailyRate || ''}
                  onChange={(e) => setNewEquipment(prev => ({ ...prev, dailyRate: Number(e.target.value) }))}
                  placeholder="e.g. 1500"
                  min="0"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            
            <div className="flex gap-3 mt-6">
              <button
                type="button"
                onClick={() => {
                  setShowAddEquipmentModal(false);
                  setNewEquipment({ name: '', category: 'Camera', dailyRate: 0, customCategory: '' });
                }}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddNewEquipment}
                disabled={!newEquipment.name.trim() || newEquipment.dailyRate <= 0 || (newEquipment.category === 'Other' && !newEquipment.customCategory.trim())}
                style={{ backgroundColor: '#2563EB', color: 'white' }}
                className="flex-1 px-4 py-2.5 rounded-lg hover:opacity-90 transition-opacity font-medium disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Add Equipment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
