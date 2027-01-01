import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CampaignForm } from './components/CampaignForm';
import { MQL_DynamicEvidenceForm } from './components/MQL_DynamicEvidenceForm';
import { MQL_LeadQualificationForm } from './components/MQL_LeadQualificationForm';
import { MQL_QualificationResult } from './components/MQL_QualificationResult';
import { SQLQualificationModule } from './components/SQLQualificationModule';
import { LeadDashboard } from './components/LeadDashboard';
import { LeadCanvas } from './components/LeadCanvas';
import { MQLToSQLDetailsPage } from './components/MQLToSQLDetailsPage';
import { OpportunityQualificaitonModule } from './components/OpportunityQualificaitonModule';
import { SQLtoOpportunity } from './components/SQLtoOpportunity';
import { SqlToOpportunityDetailsPage } from './components/SqlToOpportunityDetailsPage';
import { CsvImportModal } from './components/CsvImportModal';
import { MQLDataService } from './services/mqlDataService';
import { SQLDataService } from './services/sqlDataService';
import { PromotionDataService } from './services/promotionDataService';
import { MQLConfigService } from './services/mqlConfigLoader';
import { MQLCampaign, MQLLead, MQLQualificationResult } from '../types/mql';
import { STANDARD_COUNTRIES, parseLegacyLocationToCountryAndState } from './constants/countries';
import {
  getScopedStorageItem,
  setScopedStorageItem,
  subscribeRevOSOrgChange,
  subscribeRevOSUserChange,
} from '../utils/userIsolation';
import { useRevOS } from '../context/RevOSContext';
import { useRevOSWorkspaceFullWidth } from '../hooks/useRevOSWorkspaceFullWidth';
import { LeadQuotaExceededModal } from './components/LeadQuotaExceededModal';
import { LeadExportArchiveModal, LeadImportArchiveModal } from './components/LeadArchiveModal';
import { fetchLeadCanvasColumnCountsBackend, LeadCanvasColumnCounts } from '../services/authAdminService';
import { trackFeatureEvent } from '../services/fuimTelemetryService';
import { Plus, FolderOpen, Cpu, Users, Settings, PlusCircle, ArrowLeft, Bot, Sparkles, Activity, Check, ChevronDown, ChevronUp, Trash, Trash2, Download, Upload, RefreshCw, AlertTriangle, Target, CheckCircle2, Lock } from 'lucide-react';

const MiniScorePieChart: React.FC<{ score: number; status?: string }> = ({ score, status }) => {
  const roundedScore = Math.round(score);
  const size = 26;
  const strokeWidth = 2.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (Math.min(Math.max(roundedScore, 0), 100) / 100) * circumference;

  let strokeClass = "stroke-emerald-500";
  if (status) {
    const s = status.toLowerCase();
    if (s.includes('highly') || s === 'qualified') {
      strokeClass = "stroke-emerald-500";
    } else if (s.includes('disqualified')) {
      strokeClass = "stroke-red-500";
    } else if (s.includes('nurture')) {
      strokeClass = "stroke-accent";
    }
  }

  return (
    <div className="flex items-center gap-1.5 select-none" onClick={(e) => e.stopPropagation()}>
      <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            className="stroke-border dark:stroke-border/40"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            strokeWidth={strokeWidth}
          />
          <circle
            className={strokeClass}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="transparent"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute text-[8.5px] font-black font-sans text-text-primary leading-none">
          {roundedScore}
        </span>
      </div>
    </div>
  );
};

export const MQLModule: React.FC = () => {
  const { profile, org, subscription } = useRevOS();
  const { isFullWidth } = useRevOSWorkspaceFullWidth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [campaigns, setCampaigns] = useState<MQLCampaign[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<MQLCampaign | null>(null);
  const [leads, setLeads] = useState<MQLLead[]>([]);
  const [selectedLead, setSelectedLead] = useState<MQLLead | null>(null);
  const [selectedLeadColumnType, setSelectedLeadColumnType] = useState<'lead' | 'mql' | 'sql' | 'opp' | null>(null);
  const [quotaModalStage, setQuotaModalStage] = useState<'lead' | 'mql' | 'sql' | 'opportunity' | 'pipeline' | null>(null);
  const [columnCounts, setColumnCounts] = useState<LeadCanvasColumnCounts | null>(null);

  const leadsLimit = Math.max(
    1,
    Number(columnCounts?.limit ?? subscription?.leads_quantity ?? (profile as any)?.leads_quantity ?? (org?.org_type === 'Enterprise' ? 200 : 5))
  );
  const leadColumnUsed = columnCounts?.lead_count ?? leads.length;
  const isLeadColumnFull = leadColumnUsed >= leadsLimit;
  const [oqOpportunity, setOqOpportunity] = useState<any | null>(null);
  const [campaignFilterId, setCampaignFilterId] = useState<string>('all');
  const [targetCampaignId, setTargetCampaignId] = useState<string>('');
  const [dashboardCampaignFilter, setDashboardCampaignFilter] = useState<string>('all');
  
  // Views: campaign_config (Campaign Details), lead_list, lead_create, lead_assess, sql_handover, sql_to_opportunity, sql_to_opportunity_details
  const [view, setView] = useState<'campaign_config' | 'lead_list' | 'lead_create' | 'lead_assess' | 'lead_canvas' | 'sql_handover' | 'sql_to_opportunity' | 'sql_to_opportunity_details'>('campaign_config');
  const [loading, setLoading] = useState(true);

  // High-level horizontal navigation: 'campaign' | 'lead_canvas' | 'lead' | 'dashboard' | 'sql_qualification' | 'opportunity_qualification'
  const [activeTab, setActiveTab] = useState<'campaign' | 'lead_canvas' | 'lead' | 'dashboard' | 'sql_qualification' | 'opportunity_qualification'>('campaign');
  const [returnTab, setReturnTab] = useState<'dashboard' | 'lead_canvas' | 'campaign' | null>(null);

  useEffect(() => {
    trackFeatureEvent({
      featureId: 'LEAD-000',
      eventType: 'VIEW',
      actionName: `lead_tab_${activeTab}_view`
    });
  }, [activeTab]);

  // Campaign qualification results for the Lead Dashboard
  const [campaignQualResults, setCampaignQualResults] = useState<MQLQualificationResult[]>([]);

  // Lead Form State
  const [newLead, setNewLead] = useState({
    name: '',
    email: '',
    company_name: '',
    job_title: '',
    website: '',
    lead_industry: '',
    employee_size: '',
    location: '',
    country: '',
    state_province: '',
    annual_revenue: '',
    product_solution: '',
    phone: '',
    department: '',
    lead_date: ''
  });
  const [icpExpanded, setIcpExpanded] = useState(false);
  const [assessmentData, setAssessmentData] = useState<any[]>([]);
  const [qualResult, setQualResult] = useState<MQLQualificationResult | null>(null);
  const [savingQual, setSavingQual] = useState(false);

  const [deletedLeadIds, setDeletedLeadIds] = useState<string[]>(() => {
    try {
      const stored = getScopedStorageItem('mql_deleted_lead_ids');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });
  const [selectedLeadIds, setSelectedLeadIds] = useState<string[]>([]);
  const [showDeletedOnly, setShowDeletedOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [leadPage, setLeadPage] = useState<number>(1);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<boolean>(false);
  const [showPermanentDeleteConfirm, setShowPermanentDeleteConfirm] = useState<boolean>(false);
  const [showCsvImport, setShowCsvImport] = useState<boolean>(false);
  const [showAddOptions, setShowAddOptions] = useState<boolean>(false);
  const [showLeadExportArchive, setShowLeadExportArchive] = useState<boolean>(false);
  const [showLeadImportArchive, setShowLeadImportArchive] = useState<boolean>(false);

  useEffect(() => {
    setScopedStorageItem('mql_deleted_lead_ids', JSON.stringify(deletedLeadIds));
  }, [deletedLeadIds]);

  useEffect(() => {
    setSelectedLeadIds([]);
    setLeadPage(1);
  }, [campaignFilterId, showDeletedOnly, searchQuery]);

  useEffect(() => {
    loadInitialData();
    const handleContextReset = () => {
      try {
        const stored = getScopedStorageItem('mql_deleted_lead_ids');
        setDeletedLeadIds(stored ? JSON.parse(stored) : []);
      } catch {
        setDeletedLeadIds([]);
      }
      setSelectedCampaign(null);
      setSelectedLead(null);
      setCampaignFilterId('all');
      setDashboardCampaignFilter('all');
      setTargetCampaignId('');
      loadInitialData();
    };
    const unsubUser = subscribeRevOSUserChange(handleContextReset);
    const unsubOrg = subscribeRevOSOrgChange(handleContextReset);
    return () => {
      unsubUser();
      unsubOrg();
    };
  }, []);

  const hasLeads = leads.length > 0;

  useEffect(() => {
    if (!loading && leads.length === 0) {
      if (
        activeTab === 'lead_canvas' ||
        activeTab === 'dashboard' ||
        (activeTab === 'lead' && view !== 'lead_create')
      ) {
        setActiveTab('campaign');
        setView('campaign_config');
      }
    }
  }, [loading, leads.length, activeTab, view]);

  const handledDeepLinkRef = useRef<string>('');
  useEffect(() => {
    const queryStr = searchParams.toString();
    if (!queryStr || loading) return;
    if (handledDeepLinkRef.current === queryStr) return;

    const actionParam = searchParams.get('action');
    const tabParam = searchParams.get('tab');
    const leadIdParam = searchParams.get('leadId');
    const colParam = searchParams.get('col') as 'lead' | 'mql' | 'sql' | 'opp' | null;

    if (!actionParam && !tabParam && !leadIdParam) return;
    handledDeepLinkRef.current = queryStr;

    if (actionParam === 'add_lead') {
      openManualAddLead();
      setSearchParams({}, { replace: true });
      return;
    }

    if (actionParam === 'qualify_sql' && leadIdParam) {
      const targetLead = leads.find((l) => l.id === leadIdParam);
      if (targetLead) {
        setActiveTab('lead_canvas');
        handleEditLeadClick(targetLead, 'sql');
      } else if (leads.length > 0) {
        setActiveTab('lead_canvas');
        setView('lead_canvas');
      }
      setSearchParams({}, { replace: true });
      return;
    }

    if (leadIdParam) {
      const targetLead = leads.find((l) => l.id === leadIdParam);
      if (targetLead) {
        setActiveTab('lead_canvas');
        handleEditLeadClick(targetLead, colParam || 'lead');
      }
      setSearchParams({}, { replace: true });
      return;
    }

    if (tabParam === 'lead_canvas') {
      if (leads.length > 0) {
        setActiveTab('lead_canvas');
        setView('lead_canvas');
      } else {
        setActiveTab('campaign');
        setView('campaign_config');
      }
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, loading, leads, campaigns]);

  const refreshColumnCounts = async () => {
    try {
      const counts = await fetchLeadCanvasColumnCountsBackend(org?.id || null);
      if (counts) {
        setColumnCounts(counts);
      }
    } catch {
      // Fallback to local count if endpoint unavailable
    }
  };

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const data = await MQLDataService.getCampaigns();
      setCampaigns(data);
      
      const allLeads = await MQLDataService.getLeads();
      setLeads(allLeads);
      
      const qualResults = await MQLDataService.getAllQualificationResults();
      setCampaignQualResults(qualResults);

      void refreshColumnCounts();

      if (data.length > 0) {
        setTargetCampaignId(data[0].id);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const selectCampaign = async (campaign: MQLCampaign) => {
    setSelectedCampaign(campaign);
    setCampaignFilterId(campaign.id);
    setActiveTab('campaign');
    setView('campaign_config');
    setLoading(true);
    try {
      const data = await MQLDataService.getLeads();
      setLeads(data);
      
      const qualResults = await MQLDataService.getAllQualificationResults();
      setCampaignQualResults(qualResults);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (tab: 'campaign' | 'lead_canvas' | 'lead' | 'dashboard' | 'sql_qualification' | 'opportunity_qualification') => {
    if (!hasLeads && (tab === 'lead_canvas' || tab === 'dashboard' || tab === 'lead')) {
      return;
    }
    setReturnTab(null);
    setShowAddOptions(false);
    setActiveTab(tab);
    if (tab === 'campaign') {
      setView('campaign_config');
    } else if (tab === 'lead_canvas') {
      setView('lead_canvas');
    } else if (tab === 'lead') {
      if (view === 'campaign_config' || view === 'lead_canvas') {
        setView('lead_list');
      }
    }
  };

  const openManualAddLead = (sourceTab?: 'campaign') => {
    setShowAddOptions(false);
    if (isLeadColumnFull) {
      setQuotaModalStage('lead');
      return;
    }
    setSelectedLead(null);
    setQualResult(null);
    setAssessmentData([]);
    setNewLead({
      name: '', email: '', company_name: '', job_title: '',
      website: '', lead_industry: '', employee_size: '', location: '',
      country: '', state_province: '',
      annual_revenue: '', product_solution: '',
      phone: '', department: '', lead_date: ''
    });
    if (selectedCampaign) {
      setTargetCampaignId(selectedCampaign.id);
    } else if (campaignFilterId !== 'all') {
      setTargetCampaignId(campaignFilterId);
    } else if (campaigns.length > 0) {
      setTargetCampaignId(campaigns[0].id);
    } else {
      setTargetCampaignId('');
    }
    if (sourceTab === 'campaign') {
      setReturnTab('campaign');
    }
    setActiveTab('lead');
    setView('lead_create');
  };

  const openLeadAssessment = async (lead: MQLLead) => {
    setSelectedLead(lead);
    const leadCampaign = campaigns.find(c => c.id === lead.campaign_id);
    if (leadCampaign) {
      setSelectedCampaign(leadCampaign);
    }
    setLoading(true);
    try {
      const assessments = await MQLDataService.getAssessments(lead.id);
      setAssessmentData(assessments);
      
      const result = await MQLDataService.getQualificationResult(lead.id);
      setQualResult(result);
      
      setView('lead_assess');
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleEditLeadClick = async (lead: MQLLead, columnType?: 'lead' | 'mql' | 'sql' | 'opp') => {
    setSelectedLeadColumnType(columnType || null);
    setSelectedLead(lead);
    setTargetCampaignId(lead.campaign_id);
    const leadCampaign = campaigns.find(c => c.id === lead.campaign_id);
    if (leadCampaign) {
      setSelectedCampaign(leadCampaign);
    }
    setLoading(true);
    try {
      const assessments = await MQLDataService.getAssessments(lead.id);
      setAssessmentData(assessments);
      
      const result = await MQLDataService.getQualificationResult(lead.id);
      setQualResult(result);
      
      const extraJson = getScopedStorageItem(`mql_lead_extra_${lead.id}`);
      const extra = extraJson ? JSON.parse(extraJson) : {};

      let initialLeadData = { ...lead };
      if (columnType === 'sql') {
        const isolated = getScopedStorageItem(`sql_isolated_card_edits_${lead.id}`);
        if (isolated) {
          try {
            initialLeadData = { ...lead, ...JSON.parse(isolated) };
          } catch (e) {}
        }
      } else if (columnType === 'opp') {
        const isolated = getScopedStorageItem(`opp_isolated_card_edits_${lead.id}`);
        if (isolated) {
          try {
            initialLeadData = { ...lead, ...JSON.parse(isolated) };
          } catch (e) {}
        }
      }
      
      const rawLocation = initialLeadData.location || extra.location || '';
      const rawCountry = initialLeadData.country || extra.country || '';
      const rawStateProvince = initialLeadData.state_province || extra.state_province || '';
      const parsedLegacyLocation =
        !rawCountry && !rawStateProvince
          ? parseLegacyLocationToCountryAndState(rawLocation)
          : { country: '', state_province: '' };

      setNewLead({
        name: `${initialLeadData.first_name || ''} ${initialLeadData.last_name || ''}`.trim(),
        email: initialLeadData.email || '',
        company_name: initialLeadData.company_name || '',
        job_title: initialLeadData.job_title || '',
        website: initialLeadData.website || extra.website || '',
        lead_industry: initialLeadData.lead_industry || extra.lead_industry || '',
        employee_size: initialLeadData.employee_size || extra.employee_size || '',
        location: rawLocation,
        country: rawCountry || parsedLegacyLocation.country,
        state_province: rawStateProvince || parsedLegacyLocation.state_province,
        annual_revenue: initialLeadData.annual_revenue || extra.annual_revenue || '',
        product_solution: initialLeadData.product_solution || extra.product_solution || '',
        phone: initialLeadData.phone || extra.phone || '',
        department: initialLeadData.department || extra.department || '',
        lead_date: initialLeadData.lead_date || extra.lead_date || ''
      });
      
      // Isolate lead column clicks from mql, sql, and opp column clicks.
      // Clicks on the 'sql' and 'opp' column cards go to the dedicated SQL to Opportunity qualification flow.
      if (columnType === 'sql' || columnType === 'opp') {
        try {
          let opp = await SQLDataService.getOpportunityByMqlId(lead.id);
          if (!opp) {
            const activeCampaign = campaigns.find(c => c.id === lead.campaign_id);
            const descriptionText = `Inherited SQL Lead Profile: ${lead.first_name || ''} ${lead.last_name || ''} (${lead.job_title || ''}).`;
            const serializedDescription = JSON.stringify({
              description: descriptionText,
              opportunity_owner: 'Sales Rep',
              opportunity_stage: 'Validated Opportunity',
              estimated_revenue: lead.annual_revenue || '$100,000',
              pipeline_stage: 'Proposal'
            });
            opp = await SQLDataService.createOpportunity({
              company_name: lead.company_name || 'Enterprise Client',
              opportunity_name: `${lead.company_name || 'Enterprise'} Opportunity`,
              industry: lead.lead_industry || activeCampaign?.industry || 'Enterprise Software',
              revenue_motion: activeCampaign?.revenue_motion || 'Digital Solution Selling',
              description: serializedDescription,
              source: 'MQL Handover',
              mql_reference_id: lead.id
            });
          }
          setOqOpportunity(opp);
          setView('sql_to_opportunity_details');
        } catch (err) {
          console.error("Failed to load/create OQ opportunity:", err);
        }
      } else if (columnType === 'mql') {
        const isPromotedInDb = await PromotionDataService.isLeadPromoted(lead.id);
        const isPromoted = lead.status === 'SQL' || isPromotedInDb;

        if (isPromoted || (lead.status && (lead.status.includes('Qualified') || lead.status === 'Highly Qualified MQL'))) {
          setView('sql_handover');
        } else {
          setView('lead_create');
        }
      } else {
        setView('lead_create');
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const activeFormCampaign = campaigns.find(c => c.id === targetCampaignId);
    if (!activeFormCampaign) {
      alert('Please select or create a campaign first');
      return;
    }
    try {
      const nameParts = newLead.name.trim().split(/\s+/);
      const first_name = nameParts[0] || '';
      const last_name = nameParts.slice(1).join(' ') || '';

      const combinedLocation =
        [newLead.state_province.trim(), newLead.country.trim()].filter(Boolean).join(', ') ||
        newLead.location;

      const extraData = {
        website: newLead.website,
        lead_industry: newLead.lead_industry,
        employee_size: newLead.employee_size,
        location: combinedLocation,
        country: newLead.country,
        state_province: newLead.state_province,
        annual_revenue: newLead.annual_revenue,
        product_solution: newLead.product_solution,
        phone: newLead.phone,
        department: newLead.department,
        lead_date: newLead.lead_date,
      };

      if (selectedLead) {
        if (selectedLeadColumnType === 'sql') {
          const isolatedData = {
            first_name,
            last_name,
            email: newLead.email,
            company_name: newLead.company_name,
            job_title: newLead.job_title,
            website: newLead.website,
            lead_industry: newLead.lead_industry,
            employee_size: newLead.employee_size,
            location: combinedLocation,
            country: newLead.country,
            state_province: newLead.state_province,
            annual_revenue: newLead.annual_revenue,
            product_solution: newLead.product_solution,
            phone: newLead.phone,
            department: newLead.department,
            lead_date: newLead.lead_date,
          };
          setScopedStorageItem(`sql_isolated_card_edits_${selectedLead.id}`, JSON.stringify(isolatedData));
          alert('SQL opportunity card details updated successfully (isolated from MQL card)!');
          await loadInitialData();
          setView('lead_canvas');
          setSelectedLead(null);
          setSelectedLeadColumnType(null);
          return;
        }

        // We are updating an existing lead!
        const updated = await MQLDataService.updateLead(selectedLead.id, {
          first_name,
          last_name,
          email: newLead.email,
          company_name: newLead.company_name,
          job_title: newLead.job_title,
          campaign_id: targetCampaignId,
          website: newLead.website,
          lead_industry: newLead.lead_industry,
          employee_size: newLead.employee_size,
          location: combinedLocation,
          country: newLead.country,
          state_province: newLead.state_province,
          annual_revenue: newLead.annual_revenue,
          product_solution: newLead.product_solution,
          phone: newLead.phone,
          department: newLead.department,
          lead_date: newLead.lead_date,
        });

        setScopedStorageItem(`mql_lead_extra_${updated.id}`, JSON.stringify(extraData));

        setLeads(leads.map(l => l.id === updated.id ? updated : l));
        setSelectedLead(updated);
        alert('Lead details updated successfully!');
      } else {
        // We are creating a new lead!
        const created = await MQLDataService.createLead({
          first_name,
          last_name,
          email: newLead.email,
          company_name: newLead.company_name,
          job_title: newLead.job_title,
          campaign_id: activeFormCampaign.id,
          org_id: activeFormCampaign.org_id,
          status: 'New',
          website: newLead.website,
          lead_industry: newLead.lead_industry,
          employee_size: newLead.employee_size,
          location: combinedLocation,
          country: newLead.country,
          state_province: newLead.state_province,
          annual_revenue: newLead.annual_revenue,
          product_solution: newLead.product_solution,
          phone: newLead.phone,
          department: newLead.department,
          lead_date: newLead.lead_date,
        });

        // Save the extra fields to user-scoped localStorage
        setScopedStorageItem(`mql_lead_extra_${created.id}`, JSON.stringify(extraData));

        setLeads([created, ...leads]);
        
        // Initialize the assessments empty list from JSON configs
        try {
          const combined = MQLConfigService.getCombinedEvidenceConfig(activeFormCampaign.industry!);
          const initialAssessments: any[] = [];
          ['fit', 'intent', 'engagement', 'timing'].forEach(dim => {
            const items = combined.evidence[dim] || [];
            items.forEach((item: any) => {
              initialAssessments.push({
                evidence_id: item.evidenceId,
                dimension: dim,
                is_present: false,
                evidence_value: '',
                notes: ''
              });
            });
          });
          setAssessmentData(initialAssessments);
        } catch (err) {
          console.error('Failed to pre-fill dynamic evidence list:', err);
          setAssessmentData([]);
        }

        setQualResult(null);
        setSelectedLead(created);
        setIcpExpanded(false);
        void refreshColumnCounts();
        alert('Lead created successfully!');
      }
    } catch (e: any) {
      console.error(e);
      const errMsg = String(e?.message || '');
      if (
        e?.code === 'P0001' ||
        e?.http_status === 429 ||
        /quota|capacity|limit|exceeded|QUANTITY_QUOTA_EXCEEDED/i.test(errMsg)
      ) {
        void refreshColumnCounts();
        setQuotaModalStage('lead');
      } else {
        alert(errMsg || 'Failed to save lead');
      }
    }
  };

  const handleSaveAssessment = async () => {
    if (!selectedLead) return;
    try {
      await MQLDataService.saveAssessments(selectedLead.id, assessmentData);
      alert('Assessment saved successfully!');
    } catch (e) {
      console.error(e);
      alert('Failed to save assessment');
    }
  };

  const handleEvaluateLead = async () => {
    if (!selectedLead) return;
    setLoading(true);
    try {
      await MQLDataService.saveAssessments(selectedLead.id, assessmentData);
      
      const campaign = selectedCampaign || (selectedLead as any).mql_campaigns || campaigns.find(c => c.id === selectedLead.campaign_id);
      let combinedConfig = null;
      let ruleSet = null;
      
      if (campaign) {
        if (campaign.industry) {
          try {
            combinedConfig = MQLConfigService.getCombinedEvidenceConfig(campaign.industry);
          } catch (err) {
            console.error('Failed to get combined config:', err);
          }
        }
        if (campaign.revenue_motion) {
          try {
            ruleSet = MQLConfigService.getQualificationRuleSet(campaign.revenue_motion);
          } catch (err) {
            console.error('Failed to get qualification rule set:', err);
          }
        }
      }

      const result = await MQLDataService.evaluateLead(selectedLead.id, combinedConfig, ruleSet);
      
      setQualResult(result);
      
      const mappedStatus = 
        result.qualification_status === 'Highly Qualified MQL' || result.qualification_status === 'Qualified MQL'
          ? 'Qualified' as const
          : result.qualification_status === 'Marketing Nurture'
          ? 'Nurture' as const
          : result.qualification_status === 'Disqualified'
          ? 'Disqualified' as const
          : 'New' as const;

      // Update local state to reflect new status
      setLeads(leads.map(l => l.id === selectedLead.id ? { ...l, status: mappedStatus } : l));
      setSelectedLead({...selectedLead, status: mappedStatus});
      
      // Update campaign qualifying results list for Lead Dashboard
      setCampaignQualResults(prev => {
        const existing = prev.findIndex(r => r.lead_id === selectedLead.id);
        if (existing >= 0) {
          return prev.map((r, idx) => idx === existing ? result : r);
        }
        return [...prev, result];
      });
      
    } catch (e) {
      console.error(e);
      alert('Failed to evaluate lead');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveQualificationResult = async () => {
    if (!selectedLead || !qualResult) return;
    setSavingQual(true);
    try {
      const savedResult = await MQLDataService.saveQualificationResult(qualResult);
      setQualResult(savedResult);
      
      const mappedStatus = 
        savedResult.qualification_status === 'Highly Qualified MQL' || savedResult.qualification_status === 'Qualified MQL'
          ? 'Qualified' as const
          : savedResult.qualification_status === 'Marketing Nurture'
          ? 'Nurture' as const
          : savedResult.qualification_status === 'Disqualified'
          ? 'Disqualified' as const
          : 'New' as const;

      // Update local state to reflect new status
      setLeads(leads.map(l => l.id === selectedLead.id ? { ...l, status: mappedStatus } : l));
      setSelectedLead({...selectedLead, status: mappedStatus});
      
      // Update campaign qualifying results list for Lead Dashboard
      setCampaignQualResults(prev => {
        const existing = prev.findIndex(r => r.lead_id === selectedLead.id);
        if (existing >= 0) {
          return prev.map((r, idx) => idx === existing ? savedResult : r);
        }
        return [...prev, savedResult];
      });
      
      alert('Qualification result saved successfully to database!');
    } catch (e) {
      console.error(e);
      alert('Failed to save qualification result to database');
    } finally {
      setSavingQual(false);
    }
  };

  const renderMainContent = () => {
    if (activeTab === 'campaign') {
      return (
        <div className="space-y-6">
          <CampaignForm 
            selectedCampaign={selectedCampaign}
            onCreated={(c) => { 
              setCampaigns([c, ...campaigns]); 
              setSelectedCampaign(c);
              setActiveTab('campaign');
              setView('campaign_config');
            }} 
            onUpdated={(c) => {
              setCampaigns(campaigns.map(camp => camp.id === c.id ? c : camp));
              setSelectedCampaign(c);
            }}
            onCreateLead={() => openManualAddLead('campaign')}
            isLeadQuotaFull={isLeadColumnFull}
            leadQuotaTooltip={`Lead intake capacity reached (${leadColumnUsed}/${leadsLimit}). Upgrade or archive leads to add new ones.`}
          />
        </div>
      );
    }

    if (activeTab === 'dashboard') {
      const activeDashboardCampaign = dashboardCampaignFilter === 'all'
        ? null
        : campaigns.find(c => c.id === dashboardCampaignFilter) || null;

      const dashboardRawLeads = dashboardCampaignFilter === 'all'
        ? leads.filter(l => !deletedLeadIds.includes(l.id))
        : leads.filter(l => l.campaign_id === dashboardCampaignFilter && !deletedLeadIds.includes(l.id));

      const dashboardLeads = dashboardRawLeads.map(lead => {
        const leadQualResult = campaignQualResults.find(r => r.lead_id === lead.id);
        let ticketFromDb: any = null;
        if (leadQualResult?.recommendations && typeof leadQualResult.recommendations === 'object' && !Array.isArray(leadQualResult.recommendations)) {
          const recObj = leadQualResult.recommendations as any;
          if (recObj.handover_ticket) {
            ticketFromDb = recObj.handover_ticket;
          }
        }
        const stored = typeof window !== 'undefined' ? getScopedStorageItem(`mql_handover_${lead.id}`) : null;
        let parsedStored: any = null;
        if (stored) {
          try { parsedStored = JSON.parse(stored); } catch {}
        }
        const hasHandover = !!(ticketFromDb || parsedStored);
        
        return {
          ...lead,
          handover_status: hasHandover ? 'Handover to Sales' : lead.handover_status
        };
      });

      const dashboardQualResults = campaignQualResults.filter(r => {
        const lead = leads.find(l => l.id === r.lead_id);
        if (!lead || deletedLeadIds.includes(lead.id)) return false;
        if (dashboardCampaignFilter === 'all') return true;
        return lead.campaign_id === dashboardCampaignFilter;
      });

      return (
        <div className="space-y-6 animate-in fade-in-30 duration-200">
          <LeadDashboard 
            campaigns={campaigns}
            selectedCampaignId={dashboardCampaignFilter}
            onCampaignChange={(newCampaignId) => setDashboardCampaignFilter(newCampaignId)}
            campaign={activeDashboardCampaign}
            leads={dashboardLeads}
            qualResults={dashboardQualResults}
            onNavigateToLead={(lead, colType) => {
              setReturnTab('dashboard');
              setActiveTab('lead_canvas');
              handleEditLeadClick(lead, colType);
            }}
          />
        </div>
      );
    }

    // Now activeTab === 'lead'
    if (campaigns.length === 0) {
      return (
        <div className="p-8 text-center border border-dashed border-border rounded-2xl bg-bg-surface/30">
          <FolderOpen className="h-10 w-10 mx-auto mb-3 opacity-30 text-text-secondary" />
          <h3 className="text-xs font-black uppercase text-text-primary tracking-wider">No Active Campaigns</h3>
          <p className="text-[11px] text-text-secondary mt-1.5 max-w-sm mx-auto">
            Please create a campaign in the Campaign Canvas tab first to start managing and qualifying leads.
          </p>
        </div>
      );
    }

    if (view === 'lead_canvas') {
      const enrichedLeads = leads.filter(l => !deletedLeadIds.includes(l.id)).map(lead => {
        const leadQualResult = campaignQualResults.find(r => r.lead_id === lead.id);
        let ticketFromDb: any = null;
        if (leadQualResult?.recommendations && typeof leadQualResult.recommendations === 'object' && !Array.isArray(leadQualResult.recommendations)) {
          const recObj = leadQualResult.recommendations as any;
          if (recObj.handover_ticket) {
            ticketFromDb = recObj.handover_ticket;
          }
        }
        const stored = getScopedStorageItem(`mql_handover_${lead.id}`);
        let parsedStored: any = null;
        if (stored) {
          try { parsedStored = JSON.parse(stored); } catch {}
        }
        const hasHandover = !!(ticketFromDb || parsedStored);
        
        return {
          ...lead,
          handover_status: hasHandover ? 'Handover to Sales' : undefined
        };
      });

      return (
        <LeadCanvas 
          leads={enrichedLeads}
          campaigns={campaigns}
          onLeadSelect={handleEditLeadClick}
          onViewTable={() => handleTabChange('lead')}
          onOpenExportArchive={() => setShowLeadExportArchive(true)}
          onOpenImportArchive={() => setShowLeadImportArchive(true)}
        />
      );
    }

    if (view === 'lead_list' || view === 'campaign_config') {
      const activeFilterCampaign = campaigns.find(c => c.id === campaignFilterId);
      const filteredLeads = leads.filter(lead => {
        const isDeleted = deletedLeadIds.includes(lead.id);
        if (showDeletedOnly) {
          if (!isDeleted) return false;
        } else {
          if (isDeleted) return false;
        }

        if (campaignFilterId !== 'all' && lead.campaign_id !== campaignFilterId) {
          return false;
        }

        if (searchQuery.trim()) {
          const query = searchQuery.toLowerCase().trim();
          
          // 1. Contact Name
          const contactName = `${lead.first_name || ''} ${lead.last_name || ''}`.toLowerCase();
          
          // 2. Organization
          const org = (lead.company_name || '').toLowerCase();
          
          // 3. Title
          const title = (lead.job_title || '').toLowerCase();

          // 4. Email
          const email = (lead.email || '').toLowerCase();
          
          // 5. Segment from extra details
          let leadIndustry = '—';
          try {
            const extraJson = getScopedStorageItem(`mql_lead_extra_${lead.id}`);
            if (extraJson) {
              const extra = JSON.parse(extraJson);
              if (extra.lead_industry) {
                leadIndustry = extra.lead_industry.toLowerCase();
              }
            }
          } catch {}

          // 6. Overall Score
          const leadQualResult = campaignQualResults.find(r => r.lead_id === lead.id);
          const overallScore = leadQualResult ? `${Math.round(leadQualResult.qualification_score)}/100` : '—';
          
          // 7. Confidence Score
          let confidenceText = '—';
          if (leadQualResult && leadQualResult.confidence_score !== undefined) {
            const score = leadQualResult.confidence_score;
            confidenceText = score <= 1 ? `${Math.round(score * 100)}%` : `${score}%`;
          }

          // 8. Sales Handover status
          let isHandedOver = "no";
          if (leadQualResult) {
            let ticketFromDb: any = null;
            if (leadQualResult.recommendations && typeof leadQualResult.recommendations === 'object' && !Array.isArray(leadQualResult.recommendations)) {
              const recObj = leadQualResult.recommendations as any;
              if (recObj.handover_ticket) {
                ticketFromDb = recObj.handover_ticket;
              }
            }
            const stored = getScopedStorageItem(`mql_handover_${lead.id}`);
            let parsedStored: any = null;
            if (stored) {
              try {
                parsedStored = JSON.parse(stored);
              } catch {}
            }
            const parsed = ticketFromDb || parsedStored;
            if (parsed && parsed.is_handed_over) {
              isHandedOver = "yes";
            }
          }

          // 9. MQL Status
          const statusVal = (lead.status || 'New').toLowerCase();

          const matches = contactName.includes(query) ||
                          org.includes(query) ||
                          title.includes(query) ||
                          email.includes(query) ||
                          leadIndustry.includes(query) ||
                          overallScore.toLowerCase().includes(query) ||
                          confidenceText.toLowerCase().includes(query) ||
                          isHandedOver.includes(query) ||
                          statusVal.includes(query);

          if (!matches) return false;
        }

        return true;
      });

      const leadsPerPage = 10;
      const totalPages = Math.max(1, Math.ceil(filteredLeads.length / leadsPerPage));
      const currentPage = Math.min(leadPage, totalPages);
      const paginatedLeads = filteredLeads.slice((currentPage - 1) * leadsPerPage, currentPage * leadsPerPage);

      const handleExportCSV = () => {
        const leadsToExport = selectedLeadIds.length > 0 
          ? leads.filter(l => selectedLeadIds.includes(l.id))
          : filteredLeads;
          
        if (leadsToExport.length === 0) {
          alert("No leads to export.");
          return;
        }

        const headers = [
          "Contact Name",
          "Organization",
          "Title",
          "Email",
          "Segment",
          "Overall Score",
          "Confidence",
          "Sales Handover",
          "MQL Status"
        ];

        const rows = leadsToExport.map(lead => {
          const leadQualResult = campaignQualResults.find(r => r.lead_id === lead.id);

          let leadIndustry = '';
          try {
            const extraJson = getScopedStorageItem(`mql_lead_extra_${lead.id}`);
            if (extraJson) {
              const extra = JSON.parse(extraJson);
              if (extra.lead_industry) {
                leadIndustry = extra.lead_industry;
              }
            }
          } catch {}

          const overallScore = leadQualResult ? `${Math.round(leadQualResult.qualification_score)}` : '';

          let confidenceText = '';
          if (leadQualResult && leadQualResult.confidence_score !== undefined) {
            const score = leadQualResult.confidence_score;
            confidenceText = score <= 1 ? `${Math.round(score * 100)}%` : `${score}%`;
          }

          let isHandedOver = "No";
          if (leadQualResult) {
            let ticketFromDb: any = null;
            if (leadQualResult.recommendations && typeof leadQualResult.recommendations === 'object' && !Array.isArray(leadQualResult.recommendations)) {
              const recObj = leadQualResult.recommendations as any;
              if (recObj.handover_ticket) {
                ticketFromDb = recObj.handover_ticket;
              }
            }
            const stored = getScopedStorageItem(`mql_handover_${lead.id}`);
            let parsedStored: any = null;
            if (stored) {
              try {
                parsedStored = JSON.parse(stored);
              } catch {}
            }
            const parsed = ticketFromDb || parsedStored;
            if (parsed && parsed.is_handed_over) {
              isHandedOver = "Yes";
            }
          }

          return [
            `"${(lead.first_name || '')} ${(lead.last_name || '')}"`,
            `"${(lead.company_name || '').replace(/"/g, '""')}"`,
            `"${(lead.job_title || '').replace(/"/g, '""')}"`,
            `"${lead.email || ''}"`,
            `"${leadIndustry.replace(/"/g, '""')}"`,
            overallScore,
            confidenceText,
            isHandedOver,
            lead.status || ''
          ];
        });

        const csvContent = [
          headers.join(","),
          ...rows.map(r => r.join(","))
        ].join("\n");

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `mql_leads_export_${new Date().toISOString().slice(0, 10)}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        trackFeatureEvent({
          featureId: 'LEAD-000',
          eventType: 'EXPORT',
          actionName: 'mql_leads_csv_export',
          metadata: { row_count: leadsToExport.length }
        });
      };

      const handleDeleteSelected = () => {
        if (selectedLeadIds.length === 0) return;
        setShowDeleteConfirm(true);
      };

      const confirmDeleteLeads = () => {
        setDeletedLeadIds(prev => {
          const next = [...new Set([...prev, ...selectedLeadIds])];
          return next;
        });
        setSelectedLeadIds([]);
        setShowDeleteConfirm(false);
      };

      const handlePermanentDeleteSelected = () => {
        if (selectedLeadIds.length === 0) return;
        setShowPermanentDeleteConfirm(true);
      };

      const confirmPermanentDeleteLeads = async () => {
        try {
          setLoading(true);
          await MQLDataService.deleteLeads(selectedLeadIds);
          
          // Remove from local leads state
          setLeads(prev => prev.filter(l => !selectedLeadIds.includes(l.id)));
          
          // Remove from deleted list
          setDeletedLeadIds(prev => prev.filter(id => !selectedLeadIds.includes(id)));
          
          setSelectedLeadIds([]);
          setShowPermanentDeleteConfirm(false);
          void refreshColumnCounts();
        } catch (err) {
          console.error('Failed to permanently delete leads:', err);
          alert('Failed to permanently delete leads.');
        } finally {
          setLoading(false);
        }
      };

      const handleRestoreSelected = () => {
        if (selectedLeadIds.length === 0) return;
        setDeletedLeadIds(prev => prev.filter(id => !selectedLeadIds.includes(id)));
        setSelectedLeadIds([]);
      };

      return (
        <div className="space-y-6">
          <div className="mb-2">
            <button
              onClick={() => handleTabChange('lead_canvas')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-bg-surface/50 border border-border/70 text-text-secondary hover:text-text-primary hover:border-text-secondary/40 text-[10px] font-bold uppercase transition-all"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Lead Canvas
            </button>
          </div>
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-5 rounded-2xl bg-bg-surface/50 border border-border">
            <div>
              <span className="text-[10px] font-mono text-text-secondary uppercase">Active Leads Roster</span>
              <h2 className="text-lg font-bold text-text-primary mt-0.5">
                {campaignFilterId === 'all' ? 'All Campaigns Leads' : `${activeFilterCampaign?.name} Leads`}
              </h2>
              {campaignFilterId === 'all' ? (
                <p className="text-xs text-text-secondary mt-1">
                  Displaying all profiles qualified across all active pipeline qualification campaigns under your account.
                </p>
              ) : (
                <p className="text-xs text-text-secondary mt-1 flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md bg-accent/10 border border-accent/25 text-accent font-black font-mono text-[9px] uppercase">
                    {activeFilterCampaign?.industry || 'N/A'}
                  </span>
                  • {activeFilterCampaign?.revenue_motion?.replace(/_/g, ' ') || 'N/A'}
                </p>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full sm:w-auto">
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold text-text-secondary uppercase whitespace-nowrap">Campaign Filter:</span>
                <select
                  value={campaignFilterId}
                  onChange={(e) => setCampaignFilterId(e.target.value)}
                  className="bg-bg-surface border border-border text-text-primary font-sans text-xs rounded-xl px-3 py-2 focus:outline-none focus:border-accent min-w-[160px] shadow-sm cursor-pointer"
                >
                  <option value="all">All Campaigns</option>
                  {campaigns.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => setShowLeadExportArchive(true)}
                className="px-3.5 py-2 bg-bg-surface border border-border text-text-primary hover:border-accent/60 hover:text-accent font-bold text-xs rounded-xl transition-all shadow-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                title="Export Lead Qualification (.revos-lead) archive"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLeadImportArchive(true)}
                className="px-3.5 py-2 bg-bg-surface border border-border text-text-primary hover:border-accent/60 hover:text-accent font-bold text-xs rounded-xl transition-all shadow-sm flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                title="Import Lead Qualification (.revos-lead) archive"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import</span>
              </button>

              <div className="relative">
                <button 
                  onClick={() => {
                    if (isLeadColumnFull) {
                      setQuotaModalStage('lead');
                      return;
                    }
                    setShowAddOptions(!showAddOptions);
                  }}
                  title={isLeadColumnFull ? `Lead intake capacity reached (${leadColumnUsed}/${leadsLimit}). Upgrade or archive leads to add new ones.` : undefined}
                  className={`px-4 py-2 font-black text-xs rounded-xl transition-all shadow-md flex items-center gap-1.5 select-none justify-center whitespace-nowrap cursor-pointer ${
                    isLeadColumnFull
                      ? 'bg-neutral-800 border border-neutral-700 text-neutral-400 hover:text-white hover:border-amber-500/50'
                      : 'bg-accent text-black dark:text-black hover:opacity-90'
                  }`}
                >
                  {isLeadColumnFull ? <Lock className="h-4 w-4 text-amber-500" /> : <PlusCircle className="h-4 w-4" />}
                  <span>Add New Lead</span>
                  {isLeadColumnFull ? (
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                      Full
                    </span>
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5 ml-1 opacity-70" />
                  )}
                </button>
                
                {showAddOptions && (
                  <>
                    <div 
                      className="fixed inset-0 z-10" 
                      onClick={() => setShowAddOptions(false)}
                    />
                    <div className="absolute right-0 mt-2 w-48 bg-bg-surface border border-border rounded-xl shadow-lg z-20 py-2 animate-in fade-in slide-in-from-top-2 duration-200">
                      <button
                        onClick={() => {
                          setShowAddOptions(false);
                          setSelectedLead(null);
                          setQualResult(null);
                          setAssessmentData([]);
                          setNewLead({
                            name: '', email: '', company_name: '', job_title: '',
                            website: '', lead_industry: '', employee_size: '', location: '',
                            country: '', state_province: '',
                            annual_revenue: '', product_solution: '',
                            phone: '', department: '', lead_date: ''
                          });
                          if (campaignFilterId !== 'all') {
                            setTargetCampaignId(campaignFilterId);
                          } else if (campaigns.length > 0) {
                            setTargetCampaignId(campaigns[0].id);
                          } else {
                            setTargetCampaignId('');
                          }
                          setView('lead_create');
                        }}
                        className="w-full text-left px-4 py-2.5 text-xs font-bold text-text-primary hover:bg-bg-primary/50 transition-colors flex items-center gap-2"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Manual Add
                      </button>
                      <button
                        onClick={() => {
                          setShowAddOptions(false);
                          if (isLeadColumnFull) {
                            setQuotaModalStage('lead');
                            return;
                          }
                          setShowCsvImport(true);
                        }}
                        className="w-full text-left px-4 py-2.5 text-xs font-bold text-text-primary hover:bg-bg-primary/50 transition-colors flex items-center gap-2"
                      >
                        <Download className="h-3.5 w-3.5 rotate-180" />
                        Import CSV
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-bg-surface/30 p-4 rounded-2xl border border-border">
            <div className="flex items-center gap-4 w-full sm:w-auto text-xs font-mono font-bold text-text-secondary">
              {showDeletedOnly ? (
                <span className="flex items-center gap-1.5 text-red-500 bg-red-500/10 px-2.5 py-1 rounded-lg border border-red-500/20 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                  Viewing Deleted Leads (Trash)
                </span>
              ) : (
                <span className="text-text-secondary whitespace-nowrap">
                  {selectedLeadIds.length > 0 ? (
                    <span className="text-accent">{selectedLeadIds.length} lead(s) selected</span>
                  ) : (
                    <span>{filteredLeads.length} active lead(s)</span>
                  )}
                </span>
              )}

              {/* Search Bar */}
              <div className="relative w-full sm:w-64">
                <input
                  type="text"
                  placeholder="Search leads across all columns..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-bg-surface border border-border text-text-primary placeholder:text-text-secondary/45 font-sans text-xs font-normal rounded-xl pl-8 pr-8 py-1.5 focus:outline-none focus:border-accent shadow-sm"
                />
                <svg
                  className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-text-secondary/60"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-2 hover:text-text-primary text-text-secondary transition-colors"
                    title="Clear search"
                  >
                    <svg className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-auto">
              {showDeletedOnly ? (
                <>
                  <button
                    onClick={handleRestoreSelected}
                    disabled={selectedLeadIds.length === 0}
                    className="px-3 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-500 border border-emerald-500/30 disabled:opacity-50 font-black text-[10px] rounded-xl uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Restore Selected
                  </button>
                  <button
                    onClick={handlePermanentDeleteSelected}
                    disabled={selectedLeadIds.length === 0}
                    className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/30 disabled:opacity-50 font-black text-[10px] rounded-xl uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
                    title="Permanently delete selected leads"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Permanently Delete
                  </button>
                  <button
                    onClick={() => setShowDeletedOnly(false)}
                    className="px-3 py-1.5 bg-bg-surface border border-border text-text-primary hover:bg-bg-primary/50 font-black text-[10px] rounded-xl uppercase tracking-wider transition-all cursor-pointer"
                  >
                    Back to Active Leads
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={handleDeleteSelected}
                    disabled={selectedLeadIds.length === 0}
                    className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/30 disabled:opacity-50 font-black text-[10px] rounded-xl uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
                    title="Soft-delete selected leads"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                  <button
                    onClick={handleExportCSV}
                    className="px-3 py-1.5 bg-bg-surface border border-border text-text-primary hover:bg-bg-primary/50 font-black text-[10px] rounded-xl uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
                    title="Export listed leads to CSV"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                  <button
                    onClick={() => {
                      setShowDeletedOnly(true);
                      setSelectedLeadIds([]);
                    }}
                    className={`px-3 py-1.5 border font-black text-[10px] rounded-xl uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5 ${
                      deletedLeadIds.length > 0
                        ? 'bg-red-500/10 text-red-500 border-red-500/20 hover:bg-red-500/20'
                        : 'bg-bg-surface text-text-secondary border-border hover:bg-bg-primary/50'
                    }`}
                    title="View soft-deleted leads"
                  >
                    <Trash className="h-3.5 w-3.5" />
                    Trash ({deletedLeadIds.length})
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="bg-bg-surface border border-border rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-bg-primary/50 border-b border-border text-text-secondary font-mono uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-4 w-12 text-center select-none">
                      <input 
                        type="checkbox"
                        checked={paginatedLeads.length > 0 && paginatedLeads.every(l => selectedLeadIds.includes(l.id))}
                        onChange={(e) => {
                          if (e.target.checked) {
                            const idsToAdd = paginatedLeads.map(l => l.id);
                            setSelectedLeadIds(prev => Array.from(new Set([...prev, ...idsToAdd])));
                          } else {
                            const idsToRemove = paginatedLeads.map(l => l.id);
                            setSelectedLeadIds(prev => prev.filter(id => !idsToRemove.includes(id)));
                          }
                        }}
                        className="rounded border-border text-accent focus:ring-accent cursor-pointer h-3.5 w-3.5"
                      />
                    </th>
                    <th className="px-6 py-2.5 font-bold">Contact</th>
                    <th className="px-6 py-2.5 font-bold">Organization</th>
                    <th className="px-6 py-2.5 font-bold">Segment</th>
                    <th className="px-6 py-2.5 font-bold">Score</th>
                    <th className="px-6 py-2.5 font-bold">Confidence</th>
                    <th className="px-6 py-2.5 font-bold">Handover</th>
                    <th className="px-6 py-2.5 font-bold">MQL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-text-primary">
                  {paginatedLeads.map(lead => {
                    const leadQualResult = campaignQualResults.find(r => r.lead_id === lead.id);

                    // 1. Industry from lead details / extra JSON
                    let leadIndustry = lead.lead_industry || '—';
                    if (leadIndustry === '—') {
                      try {
                        const extraJson = getScopedStorageItem(`mql_lead_extra_${lead.id}`);
                        if (extraJson) {
                          const extra = JSON.parse(extraJson);
                          if (extra.lead_industry) {
                            leadIndustry = extra.lead_industry;
                          }
                        }
                      } catch (e) {
                        console.error("Failed to parse extra json for lead:", lead.id, e);
                      }
                    }

                    // 2. Overall Score
                    const overallScore = leadQualResult ? `${Math.round(leadQualResult.qualification_score)}/100` : '—';

                    // 3. Confidence Score formatted elegantly
                    let confidenceText = '—';
                    if (leadQualResult && leadQualResult.confidence_score !== undefined) {
                      const score = leadQualResult.confidence_score;
                      confidenceText = score <= 1 ? `${Math.round(score * 100)}%` : `${score}%`;
                    }

                    // 4. Sales Handover status
                    let isHandedOver = false;
                    if (leadQualResult) {
                      let ticketFromDb: any = null;
                      if (leadQualResult.recommendations && typeof leadQualResult.recommendations === 'object' && !Array.isArray(leadQualResult.recommendations)) {
                        const recObj = leadQualResult.recommendations as any;
                        if (recObj.handover_ticket) {
                          ticketFromDb = recObj.handover_ticket;
                        }
                      }

                      const stored = getScopedStorageItem(`mql_handover_${lead.id}`);
                      let parsedStored: any = null;
                      if (stored) {
                        try {
                          parsedStored = JSON.parse(stored);
                        } catch (e) {
                          console.error(e);
                        }
                      }

                      const parsed = ticketFromDb || parsedStored;
                      if (parsed && parsed.is_handed_over) {
                        isHandedOver = true;
                      }
                    }

                    let displayStatus = (lead.status as string) || 'New';
                    if (displayStatus === 'Qualified MQL' || displayStatus === 'Highly Qualified MQL' || displayStatus === 'SQL') {
                      displayStatus = 'Qualified';
                    } else if (displayStatus === 'Disqualified MQL') {
                      displayStatus = 'Disqualified';
                    } else if (displayStatus === 'Marketing Nurture') {
                      displayStatus = 'Nurture';
                    }

                    if (leadQualResult && leadQualResult.qualification_status) {
                      const qs = String(leadQualResult.qualification_status);
                      if (qs === 'Highly Qualified MQL' || qs === 'Qualified MQL' || qs === 'Qualified') {
                        displayStatus = 'Qualified';
                      } else if (qs === 'Marketing Nurture') {
                        displayStatus = 'Nurture';
                      } else if (qs === 'Disqualified' || qs === 'Disqualified MQL') {
                        displayStatus = 'Disqualified';
                      }
                    }

                    const statusColor = displayStatus.toLowerCase().includes('highly') || displayStatus.toLowerCase() === 'qualified'
                      ? 'text-emerald-500 bg-emerald-500/40 border-emerald-500/45'
                      : displayStatus.toLowerCase().includes('nurture')
                      ? 'text-accent bg-accent/40 border-accent/45'
                      : displayStatus.toLowerCase().includes('disqualified')
                      ? 'text-red-500 bg-red-500/40 border-red-500/45'
                      : 'text-text-secondary bg-bg-primary border-border';
                    
                    return (
                      <tr 
                        key={lead.id} 
                        onClick={() => handleEditLeadClick(lead)}
                        className="hover:bg-bg-primary/30 transition-colors cursor-pointer group"
                        title="Click to view/edit lead details"
                      >
                        <td className="px-4 py-2 text-center w-12" onClick={(e) => e.stopPropagation()}>
                          <input 
                            type="checkbox"
                            checked={selectedLeadIds.includes(lead.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedLeadIds(prev => [...prev, lead.id]);
                              } else {
                                setSelectedLeadIds(prev => prev.filter(id => id !== lead.id));
                              }
                            }}
                            className="rounded border-border text-accent focus:ring-accent cursor-pointer h-3.5 w-3.5"
                          />
                        </td>
                        <td className="px-6 py-2">
                          <div className="flex flex-col">
                            <span className="font-bold text-text-primary group-hover:text-accent transition-colors leading-tight">{lead.first_name} {lead.last_name}</span>
                            {lead.job_title && (
                              <span className="text-[10px] text-text-secondary font-normal mt-px leading-tight">{lead.job_title}</span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-2 text-text-secondary">{lead.company_name}</td>
                        <td className="px-6 py-2 text-text-secondary">{leadIndustry}</td>
                        <td className="px-6 py-2">
                          {leadQualResult ? (
                            <MiniScorePieChart score={leadQualResult.qualification_score} status={displayStatus} />
                          ) : (
                            <span className="font-mono font-bold text-text-secondary">—</span>
                          )}
                        </td>
                        <td className="px-6 py-2 font-mono font-bold text-text-secondary">{confidenceText}</td>
                        <td className="px-6 py-2">
                          <span className={`px-2.5 py-0.5 rounded-lg border font-black text-[10px] uppercase font-mono tracking-wider ${
                            isHandedOver 
                              ? 'text-green-500 bg-green-500/40 border-green-500/45' 
                              : 'text-red-500 bg-red-500/40 border-red-500/45'
                          }`}>
                            {isHandedOver ? 'Yes' : 'No'}
                          </span>
                        </td>
                        <td className="px-6 py-2">
                          <span className={`px-2.5 py-0.5 rounded-lg border font-black text-[10px] uppercase font-mono tracking-wider ${statusColor}`}>
                            {displayStatus}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredLeads.length === 0 && (
                    <tr>
                      <td colSpan={9} className="px-6 py-12 text-center text-text-secondary">
                        <Users className="h-8 w-8 mx-auto mb-2 opacity-30 text-text-secondary" />
                        No leads found matching current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {!loading && filteredLeads.length > 0 && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-4 border-t border-border bg-bg-surface text-xs text-text-secondary select-none">
                <div className="font-medium">
                  Showing <span className="font-semibold text-text-primary">{Math.min(filteredLeads.length, (currentPage - 1) * leadsPerPage + 1)}</span> to{' '}
                  <span className="font-semibold text-text-primary">{Math.min(filteredLeads.length, currentPage * leadsPerPage)}</span> of{' '}
                  <span className="font-semibold text-text-primary">{filteredLeads.length}</span> results
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setLeadPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary font-medium hover:bg-bg-primary/50 disabled:opacity-50 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    Previous
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
                    const isFirst = page === 1;
                    const isLast = page === totalPages;
                    const isWithinRange = Math.abs(page - currentPage) <= 1;

                    if (isFirst || isLast || isWithinRange) {
                      return (
                        <button
                          key={page}
                          onClick={() => setLeadPage(page)}
                          className={`inline-flex items-center justify-center w-[26px] h-[26px] rounded-full text-[13px] font-normal transition-colors cursor-pointer ${
                            currentPage === page
                              ? 'bg-accent text-white font-medium'
                              : 'border border-border hover:bg-bg-primary/50 text-text-primary'
                          }`}
                        >
                          {page}
                        </button>
                      );
                    }

                    if (
                      (page === 2 && currentPage > 3) ||
                      (page === totalPages - 1 && currentPage < totalPages - 2)
                    ) {
                      return <span key={page} className="px-1 text-text-secondary select-none">...</span>;
                    }

                    return null;
                  })}

                  <button
                    onClick={() => setLeadPage(prev => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-bg-surface text-text-primary font-medium hover:bg-bg-primary/50 disabled:opacity-50 disabled:pointer-events-none transition-colors cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Soft Delete Confirmation Modal */}
          {showDeleteConfirm && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-bg-surface border border-border rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
                <div className="p-6">
                  <div className="flex items-center gap-3 text-red-500 mb-3.5">
                    <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/20">
                      <Trash2 className="h-5 w-5" />
                    </div>
                    <h3 className="text-sm font-bold text-text-primary uppercase tracking-wider font-sans">Move to Trash</h3>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed mb-6 font-sans">
                    Are you sure you want to move the <span className="font-bold text-text-primary">{selectedLeadIds.length}</span> selected lead(s) to the Trash? They will be hidden from your active list but can be restored later.
                  </p>
                  <div className="flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(false)}
                      className="px-4 py-2 bg-bg-primary hover:bg-bg-primary/80 border border-border text-text-primary font-black text-[10px] rounded-xl uppercase tracking-wider transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={confirmDeleteLeads}
                      className="px-4 py-2 bg-red-500 hover:opacity-90 text-white font-black text-[10px] rounded-xl uppercase tracking-wider transition-all cursor-pointer"
                    >
                      Move to Trash
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Permanent Delete Confirmation Modal */}
          {showPermanentDeleteConfirm && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
              <div className="bg-bg-surface border border-border rounded-2xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200">
                <div className="p-6">
                  <div className="flex items-center gap-3 text-red-600 mb-3.5">
                    <div className="p-2 rounded-xl bg-red-600/10 border border-red-600/20">
                      <AlertTriangle className="h-5 w-5" />
                    </div>
                    <h3 className="text-sm font-bold text-text-primary uppercase tracking-wider font-sans">Permanently Delete Leads</h3>
                  </div>
                  <p className="text-xs text-text-secondary leading-relaxed mb-6 font-sans">
                    Warning: This action is irreversible. Are you sure you want to permanently delete the <span className="font-bold text-text-primary">{selectedLeadIds.length}</span> selected lead(s) and all their qualification results/assessments from the database?
                  </p>
                  <div className="flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setShowPermanentDeleteConfirm(false)}
                      className="px-4 py-2 bg-bg-primary hover:bg-bg-primary/80 border border-border text-text-primary font-black text-[10px] rounded-xl uppercase tracking-wider transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={confirmPermanentDeleteLeads}
                      className="px-4 py-2 bg-red-600 hover:opacity-90 text-white font-black text-[10px] rounded-xl uppercase tracking-wider transition-all cursor-pointer"
                    >
                      Delete Permanently
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      );
    }

    if (view === 'lead_create') {
      const isLeadSaved = selectedLead !== null;
      const isSaved = false; // Set to false to bypass disabled={isSaved} on all inputs
      const formValues = newLead;
      const activeFormCampaign = campaigns.find(c => c.id === targetCampaignId);

      return (
        <div className="space-y-6">
          <div className="p-6 sm:p-8 rounded-2xl bg-bg-surface border border-border space-y-6">
            <div className="flex justify-between items-start pb-4 border-b border-border/40">
              <div>
                <span className="text-[10px] sm:text-xs font-mono font-bold tracking-[0.2em] text-text-secondary/60 uppercase block">
                  {isLeadSaved ? 'SAVED LEAD PROFILE' : 'NEW LEAD'}
                </span>
                <h2 className="text-xl sm:text-2xl font-black font-sans text-text-primary tracking-tight">Lead Details</h2>
              </div>
              <div className="flex items-center gap-3">
                {isLeadSaved && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedLead(null);
                      setQualResult(null);
                      setAssessmentData([]);
                      setNewLead({
                        name: '',
                        email: '',
                        company_name: '',
                        job_title: '',
                        website: '',
                        lead_industry: '',
                        employee_size: '',
                        location: '',
                        country: '',
                        state_province: '',
                        annual_revenue: '',
                        product_solution: '',
                        phone: '',
                        department: '',
                        lead_date: ''
                      });
                    }}
                    className="px-5 py-2.5 bg-accent/10 border border-accent/20 hover:bg-accent hover:text-black hover:border-accent text-accent font-sans font-bold text-xs tracking-tight rounded-xl transition-all shadow-sm select-none"
                  >
                    + Create Another Lead
                  </button>
                )}
                <button 
                  type="button"
                  onClick={() => { 
                    setSelectedLead(null); 
                    if (returnTab === 'dashboard') {
                      setReturnTab(null);
                      setActiveTab('dashboard');
                    } else if (returnTab === 'campaign') {
                      setReturnTab(null);
                      setActiveTab('campaign');
                      setView('campaign_config');
                    } else {
                      setView(activeTab === 'lead_canvas' ? 'lead_canvas' : 'lead_list'); 
                    }
                  }} 
                  className="text-xs sm:text-sm font-mono text-text-secondary hover:text-accent transition-colors flex items-center gap-1 cursor-pointer select-none font-bold"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Campaign Parameters Area (Auto-populated/Selectable) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 py-1">
              <div className="space-y-1">
                <span className="text-xs font-bold text-text-primary font-sans block">Campaign Assignment:</span>
                {isLeadSaved ? (
                  <p className="text-xs text-text-secondary font-medium">
                    {campaigns.find(c => c.id === selectedLead.campaign_id)?.name || 'Unknown Campaign'}
                  </p>
                ) : (
                  <select
                    value={targetCampaignId}
                    onChange={(e) => setTargetCampaignId(e.target.value)}
                    className="bg-bg-surface border border-border text-text-primary font-sans text-xs rounded-xl px-3 py-1.5 focus:outline-none focus:border-accent w-full max-w-xs shadow-sm cursor-pointer"
                  >
                    {campaigns.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                )}
              </div>
              <div className="space-y-1">
                <span className="text-xs font-bold text-text-primary font-sans block">Industry:</span>
                <p className="text-xs text-text-secondary font-medium">{activeFormCampaign?.industry || 'N/A'}</p>
              </div>
              <div className="space-y-1">
                <span className="text-xs font-bold text-text-primary font-sans block">Revenue Motion:</span>
                <p className="text-xs text-text-secondary font-medium">
                  {activeFormCampaign?.revenue_motion ? activeFormCampaign.revenue_motion.replace(/_/g, ' ') : 'N/A'}
                </p>
              </div>
              <div className="space-y-1 col-span-1 sm:col-span-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-text-primary font-sans block">Ideal Customer Profile (ICP):</span>
                  <button 
                    type="button"
                    onClick={() => setIcpExpanded(!icpExpanded)}
                    className="p-1 rounded bg-bg-primary border border-border hover:border-accent text-accent transition-all cursor-pointer flex items-center justify-center text-xs font-black h-5 w-5 animate-in"
                  >
                    {icpExpanded ? '−' : '+'}
                  </button>
                </div>
                {icpExpanded ? (
                  <div className="p-4 rounded-xl bg-bg-primary/50 border border-border mt-2 space-y-3.5 animate-in fade-in duration-200 max-w-full">
                    {(() => {
                      if (!activeFormCampaign || !activeFormCampaign.icp_definition) {
                        return <p className="text-xs text-text-secondary">No ICP definition configured.</p>;
                      }
                      
                      let icpObj: Record<string, string> = {};
                      let isJson = false;
                      try {
                        icpObj = JSON.parse(activeFormCampaign.icp_definition);
                        isJson = typeof icpObj === 'object' && icpObj !== null;
                      } catch (e) {
                        isJson = false;
                      }

                      if (isJson) {
                        const fields = [
                          { key: 'company_size', label: 'Company Size:' },
                          { key: 'industry', label: 'Industry:' },
                          { key: 'geography', label: 'Geography:' },
                          { key: 'buying_triggers', label: 'Buying Triggers:' },
                          { key: 'budget_characteristics', label: 'Budget Characteristics:' },
                          { key: 'decision_structure', label: 'Decision Structure:' },
                        ];

                        const activeFields = fields.filter(f => icpObj[f.key]?.trim());
                        
                        if (activeFields.length === 0) {
                          return <p className="text-xs text-text-secondary">No ICP details configured.</p>;
                        }

                        return (
                          <div className="space-y-3.5 max-w-full">
                            {activeFields.map(f => (
                              <div key={f.key} className="block max-w-full">
                                <span className="text-xs font-bold text-text-primary font-sans block">
                                  {f.label}
                                </span>
                                <span className="text-[11px] text-text-secondary/90 font-medium mt-0.5 block whitespace-normal break-words leading-relaxed w-full">
                                  {icpObj[f.key]}
                                </span>
                              </div>
                            ))}
                          </div>
                        );
                      }

                      // Fallback for raw text: let's parse line-by-line for key-value labels
                      const lines = activeFormCampaign.icp_definition.split('\n').map(l => l.trim()).filter(Boolean);
                      return (
                        <div className="space-y-3.5 max-w-full">
                          {lines.map((line, idx) => {
                            const colonIndex = line.indexOf(':');
                            if (colonIndex > 0 && colonIndex < 40) { // avoid URLs with colons
                              const label = line.substring(0, colonIndex + 1).trim();
                              const content = line.substring(colonIndex + 1).trim();
                              if (content) {
                                return (
                                  <div key={idx} className="block max-w-full">
                                    <span className="text-xs font-bold text-text-primary font-sans block">
                                      {label}
                                    </span>
                                    <span className="text-[11px] text-text-secondary/90 font-medium mt-0.5 block whitespace-normal break-words leading-relaxed w-full">
                                      {content}
                                    </span>
                                  </div>
                                );
                              }
                            }
                            return (
                              <p key={idx} className="text-[11px] text-text-secondary/90 font-medium leading-relaxed break-words whitespace-normal block w-full">
                                {line}
                              </p>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Form Fields Grid */}
            <form onSubmit={handleCreateLead} className="space-y-6 pt-4 border-t border-border/40">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-5">
                {/* Left Column */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Company Name *</label>
                    <input 
                      required 
                      disabled={isSaved}
                      type="text" 
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner" 
                      value={formValues.company_name} 
                      onChange={e => setNewLead({...newLead, company_name: e.target.value})} 
                      placeholder="ABC Company"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Website</label>
                    <input 
                      disabled={isSaved}
                      type="text" 
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner" 
                      value={formValues.website} 
                      onChange={e => setNewLead({...newLead, website: e.target.value})} 
                      placeholder="https://abc.com"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Business Segment *</label>
                    <input
                      required
                      disabled={isSaved}
                      type="text"
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner"
                      value={formValues.lead_industry}
                      onChange={e => setNewLead({...newLead, lead_industry: e.target.value})}
                      placeholder="e.g. Infrastructure Projects, SaaS / Software"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Employee Size</label>
                    <input 
                      disabled={isSaved}
                      type="text" 
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner" 
                      value={formValues.employee_size} 
                      onChange={e => setNewLead({...newLead, employee_size: e.target.value})} 
                      placeholder="1000"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Country</label>
                      <select
                        disabled={isSaved}
                        className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none font-sans shadow-inner cursor-pointer"
                        value={formValues.country}
                        onChange={e => setNewLead({...newLead, country: e.target.value})}
                      >
                        <option value="" className="bg-bg-surface text-text-secondary">Select Country</option>
                        {formValues.country && !STANDARD_COUNTRIES.includes(formValues.country) && (
                          <option value={formValues.country} className="bg-bg-surface text-text-primary">
                            {formValues.country}
                          </option>
                        )}
                        {STANDARD_COUNTRIES.map((countryName) => (
                          <option key={countryName} value={countryName} className="bg-bg-surface text-text-primary">
                            {countryName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">State/Province</label>
                      <input
                        disabled={isSaved}
                        type="text"
                        className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner"
                        value={formValues.state_province}
                        onChange={e => setNewLead({...newLead, state_province: e.target.value})}
                        placeholder="State / Province"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Annual Revenue</label>
                    <input 
                      disabled={isSaved}
                      type="text" 
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner" 
                      value={formValues.annual_revenue} 
                      onChange={e => setNewLead({...newLead, annual_revenue: e.target.value})} 
                      placeholder="$100,000,000"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Product/Solution</label>
                    <input
                      disabled={isSaved}
                      type="text"
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner"
                      value={formValues.product_solution}
                      onChange={e => setNewLead({...newLead, product_solution: e.target.value})}
                      placeholder="e.g. Cloud Data Platform, Enterprise Security Suite"
                    />
                  </div>
                </div>

                {/* Right Column */}
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Name *</label>
                    <input 
                      required 
                      disabled={isSaved}
                      type="text" 
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner" 
                      value={formValues.name} 
                      onChange={e => setNewLead({...newLead, name: e.target.value})} 
                      placeholder="John Smith"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Email *</label>
                    <input 
                      required 
                      disabled={isSaved}
                      type="email" 
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner" 
                      value={formValues.email} 
                      onChange={e => setNewLead({...newLead, email: e.target.value})} 
                      placeholder="john.smith@abc.com"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Phone</label>
                    <input 
                      disabled={isSaved}
                      type="text" 
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner" 
                      value={formValues.phone} 
                      onChange={e => setNewLead({...newLead, phone: e.target.value})} 
                      placeholder="+00 0000 0000"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Title *</label>
                    <input 
                      required 
                      disabled={isSaved}
                      type="text" 
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner" 
                      value={formValues.job_title} 
                      onChange={e => setNewLead({...newLead, job_title: e.target.value})} 
                      placeholder="Vice President Operations"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Department</label>
                    <input 
                      disabled={isSaved}
                      type="text" 
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner" 
                      value={formValues.department} 
                      onChange={e => setNewLead({...newLead, department: e.target.value})} 
                      placeholder="Operations"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-text-primary mb-1.5 font-sans">Date</label>
                    <input 
                      disabled={isSaved}
                      type="text" 
                      className="w-full bg-bg-primary/40 disabled:opacity-75 disabled:cursor-not-allowed border border-border focus:border-accent/40 rounded-xl px-3.5 py-3 text-xs text-text-primary focus:outline-none placeholder-text-secondary/40 font-sans shadow-inner" 
                      value={formValues.lead_date} 
                      onChange={e => setNewLead({...newLead, lead_date: e.target.value})} 
                      placeholder="DD/MM/YYYY"
                    />
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end pt-4">
                <button 
                  type="submit" 
                  disabled={loading}
                  className={`px-5 py-2.5 disabled:bg-[#1A1C20]/45 disabled:text-text-secondary disabled:cursor-not-allowed text-white font-bold text-xs tracking-tight rounded-xl transition-all shadow-sm cursor-pointer select-none font-sans ${
                    isLeadSaved 
                      ? 'bg-accent hover:bg-accent/90' 
                      : 'bg-[#0B0C0E] hover:bg-[#1A1C20]'
                  }`}
                >
                  {isLeadSaved ? 'Update Lead Details' : 'Save'}
                </button>
              </div>
            </form>
          </div>

          {/* Lead Qualification Form Unfolds Right Below */}
          {isLeadSaved && (
            <div className="p-6 sm:p-8 rounded-2xl bg-bg-surface border border-border space-y-6 animate-in fade-in duration-300">
              <MQL_LeadQualificationForm
                campaign={selectedCampaign || campaigns.find(c => c.id === selectedLead?.campaign_id) || campaigns[0]}
                lead={selectedLead!}
                initialData={assessmentData}
                onChange={setAssessmentData}
                onSave={handleSaveAssessment}
                onRun={handleEvaluateLead}
                loading={loading}
              />
            </div>
          )}

          {/* AI Qualification Results displays right below after evaluation */}
          {isLeadSaved && qualResult && (
            <div className="animate-in fade-in slide-in-from-top-3 duration-300">
              <MQL_QualificationResult 
                result={qualResult} 
                onSave={handleSaveQualificationResult}
                saving={savingQual}
              />
            </div>
          )}
        </div>
      );
    }

    if (view === 'lead_assess' && selectedLead) {
      let extra: any = {};
      try {
        const extraJson = getScopedStorageItem(`mql_lead_extra_${selectedLead.id}`);
        if (extraJson) {
          extra = JSON.parse(extraJson);
        }
      } catch (e) {
        console.error(e);
      }

      const website = selectedLead.website || extra.website;
      const lead_industry = selectedLead.lead_industry || extra.lead_industry;
      const employee_size = selectedLead.employee_size || extra.employee_size;
      const location = selectedLead.location || extra.location;
      const rawCountry = selectedLead.country || extra.country || '';
      const rawStateProvince = selectedLead.state_province || extra.state_province || '';
      const parsedLegacyLocation =
        !rawCountry && !rawStateProvince
          ? parseLegacyLocationToCountryAndState(location)
          : { country: '', state_province: '' };
      const country = rawCountry || parsedLegacyLocation.country;
      const state_province = rawStateProvince || parsedLegacyLocation.state_province;
      const annual_revenue = selectedLead.annual_revenue || extra.annual_revenue;
      const product_solution = selectedLead.product_solution || extra.product_solution;
      const phone = selectedLead.phone || extra.phone;
      const department = selectedLead.department || extra.department;
      const lead_date = selectedLead.lead_date || extra.lead_date;

      const hasMetadata = website || lead_industry || employee_size || country || state_province || location || annual_revenue || product_solution || phone || department || lead_date;

      return (
        <div className="space-y-6">
          <div className="p-5 rounded-2xl bg-bg-surface border border-border">
            <button 
              onClick={() => { setSelectedLead(null); setView(activeTab === 'lead_canvas' ? 'lead_canvas' : 'lead_list'); }} 
              className="text-xs font-mono text-text-secondary hover:text-accent transition-colors flex items-center gap-1.5 mb-3"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to Leads Register
            </button>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <span className="text-[10px] font-mono text-text-secondary uppercase">Active Assessment Session</span>
                <h2 className="text-xl font-black text-text-primary mt-0.5">{selectedLead.first_name} {selectedLead.last_name}</h2>
                <p className="text-xs text-text-secondary">{selectedLead.job_title} at <span className="font-bold text-text-primary">{selectedLead.company_name}</span></p>
              </div>
            </div>

            {/* Redesigned Leads Profile Metadata */}
            {hasMetadata && (
              <div className="mt-5 pt-5 border-t border-border grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
                {website && (
                  <div>
                    <span className="text-[10px] font-mono text-text-secondary uppercase block">Website</span>
                    <a href={website} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline font-medium truncate block mt-0.5">{website}</a>
                  </div>
                )}
                {lead_industry && (
                  <div>
                    <span className="text-[10px] font-mono text-text-secondary uppercase block">Business Segment</span>
                    <span className="text-text-primary font-bold mt-0.5 block">{lead_industry}</span>
                  </div>
                )}
                {employee_size && (
                  <div>
                    <span className="text-[10px] font-mono text-text-secondary uppercase block">Employee Size</span>
                    <span className="text-text-primary font-bold mt-0.5 block">{employee_size}</span>
                  </div>
                )}
                {country && (
                  <div>
                    <span className="text-[10px] font-mono text-text-secondary uppercase block">Country</span>
                    <span className="text-text-primary font-bold mt-0.5 block">{country}</span>
                  </div>
                )}
                {state_province && (
                  <div>
                    <span className="text-[10px] font-mono text-text-secondary uppercase block">State/Province</span>
                    <span className="text-text-primary font-bold mt-0.5 block">{state_province}</span>
                  </div>
                )}
                {!country && !state_province && location && (
                  <div>
                    <span className="text-[10px] font-mono text-text-secondary uppercase block">Location</span>
                    <span className="text-text-primary font-bold mt-0.5 block">{location}</span>
                  </div>
                )}
                {annual_revenue && (
                  <div>
                    <span className="text-[10px] font-mono text-text-secondary uppercase block">Annual Revenue</span>
                    <span className="text-text-primary font-bold mt-0.5 block">{annual_revenue}</span>
                  </div>
                )}
                {product_solution && (
                  <div>
                    <span className="text-[10px] font-mono text-text-secondary uppercase block">Product/Solution</span>
                    <span className="text-text-primary font-bold mt-0.5 block">{product_solution}</span>
                  </div>
                )}
                {phone && (
                  <div>
                    <span className="text-[10px] font-mono text-text-secondary uppercase block">Phone</span>
                    <span className="text-text-primary font-bold mt-0.5 block">{phone}</span>
                  </div>
                )}
                {department && (
                  <div>
                    <span className="text-[10px] font-mono text-text-secondary uppercase block">Department</span>
                    <span className="text-text-primary font-bold mt-0.5 block">{department}</span>
                  </div>
                )}
                {lead_date && (
                  <div>
                    <span className="text-[10px] font-mono text-text-secondary uppercase block">Date</span>
                    <span className="text-text-primary font-bold mt-0.5 block">{lead_date}</span>
                  </div>
                )}
              </div>
            )}
          </div>
          
          <div className="p-6 sm:p-8 rounded-2xl bg-bg-surface border border-border">
            <MQL_LeadQualificationForm
              campaign={selectedCampaign || campaigns.find(c => c.id === selectedLead?.campaign_id) || campaigns[0]}
              lead={selectedLead}
              initialData={assessmentData}
              onChange={setAssessmentData}
              onSave={handleSaveAssessment}
              onRun={handleEvaluateLead}
              loading={loading}
            />
          </div>

          {qualResult && (
            <div className="animate-in fade-in slide-in-from-top-3 duration-300">
              <MQL_QualificationResult 
                result={qualResult} 
                onSave={handleSaveQualificationResult}
                saving={savingQual}
              />
            </div>
          )}
        </div>
      );
    }

    if (view === 'sql_to_opportunity_details' && selectedLead && oqOpportunity) {
      return (
        <SqlToOpportunityDetailsPage
          opportunity={oqOpportunity}
          onBack={() => {
            setSelectedLead(null);
            setOqOpportunity(null);
            if (returnTab === 'dashboard') {
              setReturnTab(null);
              setActiveTab('dashboard');
            } else {
              setView('lead_canvas');
            }
          }}
          onProceedToOQ={() => {
            setView('sql_to_opportunity');
          }}
        />
      );
    }

    if (view === 'sql_to_opportunity' && selectedLead && oqOpportunity) {
      return (
        <SQLtoOpportunity 
          opportunity={oqOpportunity}
          onBack={() => {
            setSelectedLead(null);
            setOqOpportunity(null);
            if (returnTab === 'dashboard') {
              setReturnTab(null);
              setActiveTab('dashboard');
            } else {
              setView('lead_canvas');
            }
          }}
          onPromotedStatusChanged={async () => {
            try {
              const fetchedLeads = await MQLDataService.getLeads();
              setLeads(fetchedLeads);
              void refreshColumnCounts();
            } catch (err) {
              console.error(err);
            }
          }}
        />
      );
    }

    if (view === 'sql_handover' && selectedLead) {
      return (
        <MQLToSQLDetailsPage 
          lead={selectedLead}
          campaign={selectedCampaign}
          qualResult={qualResult}
          onBack={() => {
            setSelectedLead(null);
            if (returnTab === 'dashboard') {
              setReturnTab(null);
              setActiveTab('dashboard');
            } else {
              setView('lead_canvas');
            }
          }}
          onPromoteSuccess={async () => {
            try {
              const fetchedLeads = await MQLDataService.getLeads();
              setLeads(fetchedLeads);
              void refreshColumnCounts();
            } catch (err) {
              console.error(err);
            }
            setSelectedLead(null);
            if (returnTab === 'dashboard') {
              setReturnTab(null);
              setActiveTab('dashboard');
            } else {
              setView('lead_canvas');
              // Navigate the user to the Lead Canvas tab so they see their new opportunity instantly!
              handleTabChange('lead_canvas');
            }
          }}
        />
      );
    }

    return null;
  };

  return (
    <div
      className={`flex flex-col min-h-screen bg-bg-primary text-text-primary px-4 sm:px-6 md:px-8 py-6 space-y-6 transition-all duration-300 ${
        isFullWidth ? 'w-full max-w-none' : 'max-w-7xl mx-auto'
      }`}
    >
      {/* Module Title Header panel */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-border pb-5">
        <div>
          <div className="text-[10px] sm:text-xs font-mono font-bold tracking-[0.2em] text-accent uppercase flex items-center gap-1.5 mb-1.5">
            <Cpu className="h-4 w-4 text-accent" />
            Layer 2 Commercial Reasoning Modules
          </div>
          <h1 className="text-xl sm:text-2xl font-black font-sans text-text-primary tracking-tight">Lead Qualification Engine</h1>
        </div>

        {/* Database Status Tag */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-accent/10 border border-accent/25">
            <div className="h-1.5 w-1.5 rounded-full bg-[#00F090]" />
            <span className="text-[10px] font-mono font-black text-accent uppercase tracking-widest">CONNECTED WITH SUPABASE CLOUD</span>
          </div>
        </div>
      </div>

      {/* Horizontal rolling workflow timeline stepper (Campaign Canvas, Lead Canvas, Lead Dashboard) */}
      <div className="p-4 rounded-2xl bg-bg-surface/60 border border-border/80 shadow relative">
        <div className="flex items-center justify-between pointer-events-none mb-3 border-b border-border/40 pb-2">
          <span className="text-[10px] font-mono text-text-secondary uppercase">Unified qualification lifecycle sequence</span>
          <span className="text-xs font-bold text-accent">
            Active qualification step: {
              activeTab === 'campaign' ? '1 / 3' : (activeTab === 'lead_canvas' || activeTab === 'lead') ? '2 / 3' : '3 / 3'
            }
          </span>
        </div>

        {/* Rolling wrapper */}
        <div className="overflow-x-auto overflow-y-hidden whitespace-nowrap custom-scrollbar-horizontal py-1 pb-3 flex items-center gap-2">
          <button
            onClick={() => handleTabChange('campaign')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-[10px] sm:text-xs font-bold uppercase transition-all shrink-0 cursor-pointer ${
              activeTab === 'campaign'
                ? 'bg-accent border-accent text-black font-black scale-105 shadow-md shadow-accent/15'
                : 'bg-bg-primary/50 border-border/70 text-text-secondary hover:text-text-primary hover:border-text-secondary/40'
            }`}
          >
            <span className="font-mono">1.</span>
            <span>Campaign Canvas</span>
          </button>

          <button
            onClick={() => handleTabChange('lead_canvas')}
            disabled={!hasLeads}
            title={!hasLeads ? 'Create at least one lead first to unlock Lead Canvas' : undefined}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-[10px] sm:text-xs font-bold uppercase transition-all shrink-0 ${
              !hasLeads
                ? 'bg-bg-primary/30 border-border/50 text-text-secondary/45 cursor-not-allowed'
                : activeTab === 'lead_canvas' || activeTab === 'lead'
                ? 'bg-accent border-accent text-black font-black scale-105 shadow-md shadow-accent/15 cursor-pointer'
                : 'bg-bg-primary/50 border-border/70 text-text-secondary hover:text-text-primary hover:border-text-secondary/40 cursor-pointer'
            }`}
          >
            <span className="font-mono">2.</span>
            <span>Lead Canvas</span>
          </button>

          <button
            onClick={() => handleTabChange('dashboard')}
            disabled={!hasLeads}
            title={!hasLeads ? 'Create at least one lead first to unlock Lead Dashboard' : undefined}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-[10px] sm:text-xs font-bold uppercase transition-all shrink-0 ${
              !hasLeads
                ? 'bg-bg-primary/30 border-border/50 text-text-secondary/45 cursor-not-allowed'
                : activeTab === 'dashboard'
                ? 'bg-accent border-accent text-black font-black scale-105 shadow-md shadow-accent/15 cursor-pointer'
                : 'bg-bg-primary/50 border-border/70 text-text-secondary hover:text-text-primary hover:border-text-secondary/40 cursor-pointer'
            }`}
          >
            <span className="font-mono">3.</span>
            <span>Lead Dashboard</span>
          </button>
        </div>
      </div>

      {/* Main Core Columns */}
      {activeTab === 'opportunity_qualification' ? (
        <div className="bg-bg-surface border border-border rounded-2xl shadow-sm p-6">
          <OpportunityQualificaitonModule />
        </div>
      ) : activeTab === 'sql_qualification' ? (
        <div className="bg-bg-surface border border-border rounded-2xl shadow-sm overflow-hidden">
          <SQLQualificationModule />
        </div>
      ) : activeTab === 'campaign' ? (
        <div className="space-y-4">
          {/* Empty-State Entry Point when user has 0 created leads */}
          {!loading && !hasLeads && (
            <div className="p-6 sm:p-7 rounded-2xl bg-bg-surface/60 border border-border shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/70 pb-5">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center shrink-0">
                    <Target className="h-6 w-6 text-accent" />
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-[9px] sm:text-[10px] font-mono font-bold text-accent uppercase tracking-widest block">
                      Lead Qualification Workspace · Ready to Initialize
                    </span>
                    <h2 className="text-base sm:text-xl font-black text-text-primary tracking-tight">
                      Create Your First Qualification Lead
                    </h2>
                    <p className="text-xs text-text-secondary leading-relaxed max-w-2xl">
                      No leads have been created yet. Create a qualification campaign first, then add your first lead to unlock <span className="text-text-primary font-semibold">Lead Canvas</span> and <span className="text-text-primary font-semibold">Lead Dashboard</span>.
                    </p>
                  </div>
                </div>

                <div className="flex sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowLeadImportArchive(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-bg-surface border border-border text-text-primary hover:border-accent/60 hover:text-accent font-bold text-xs rounded-xl transition-all shadow-sm cursor-pointer whitespace-nowrap"
                    title="Import Lead Qualification (.revos-lead) archive with campaigns & opportunities"
                  >
                    <Upload className="h-4 w-4 text-accent" />
                    <span>Import Opportunities (.revos-lead)</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className={`p-4 rounded-xl border space-y-3 ${
                  campaigns.length === 0
                    ? 'bg-accent/5 border-accent/40'
                    : 'bg-bg-primary/45 border-emerald-500/30'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold text-accent uppercase">
                      1. Create Qualification Campaign
                    </span>
                    {campaigns.length > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-mono font-bold">
                        <CheckCircle2 className="h-3 w-3" />
                        {campaigns.length} Ready
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-accent/15 border border-accent/30 text-accent text-[10px] font-mono font-bold">
                        Step 1
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    Define your campaign name, target industry model, and ICP parameters in the form below.
                  </p>
                  {campaigns.length === 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCampaign(null);
                          setView('campaign_config');
                          if (typeof document !== 'undefined') {
                            const panel = document.getElementById('campaign-canvas-form-panel');
                            panel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            const firstInput = panel?.querySelector('textarea, input[type="text"]') as HTMLElement | null;
                            firstInput?.focus();
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-accent text-black font-black text-xs rounded-xl hover:opacity-90 transition-all shadow-sm cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Create New Campaign
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLeadImportArchive(true)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-bg-surface border border-border text-text-primary hover:border-accent/60 hover:text-accent font-bold text-xs rounded-xl transition-all shadow-sm cursor-pointer"
                        title="Import Lead Qualification (.revos-lead) archive to restore campaigns and leads"
                      >
                        <Upload className="h-3.5 w-3.5 text-accent" />
                        <span>Import Archive</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className={`p-4 rounded-xl border space-y-3 ${
                  campaigns.length > 0
                    ? 'bg-accent/5 border-accent/40'
                    : 'bg-bg-primary/35 border-border/70 opacity-75'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold text-accent uppercase">
                      2. Add New Lead
                    </span>
                    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-mono font-bold ${
                      campaigns.length > 0
                        ? 'bg-accent/15 border-accent/30 text-accent'
                        : 'bg-bg-surface border-border text-text-secondary'
                    }`}>
                      {campaigns.length > 0 ? 'Next Step' : 'Requires Step 1'}
                    </span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    Add your first lead manually or import via CSV to begin MQL evaluation and unlock Lead Canvas &amp; Lead Dashboard.
                  </p>
                  {campaigns.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openManualAddLead('campaign')}
                        title={isLeadColumnFull ? `Lead intake capacity reached (${leadColumnUsed}/${leadsLimit}). Upgrade or archive leads to add new ones.` : undefined}
                        className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 font-black text-xs rounded-xl transition-all shadow-sm cursor-pointer ${
                          isLeadColumnFull
                            ? 'bg-neutral-800 border border-neutral-700 text-neutral-400 hover:text-white hover:border-amber-500/50'
                            : 'bg-accent text-black hover:opacity-90'
                        }`}
                      >
                        {isLeadColumnFull ? <Lock className="h-3.5 w-3.5 text-amber-500" /> : <PlusCircle className="h-3.5 w-3.5" />}
                        <span>Manual Add Lead</span>
                        {isLeadColumnFull && (
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            Full
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isLeadColumnFull) {
                            setQuotaModalStage('lead');
                            return;
                          }
                          setShowCsvImport(true);
                        }}
                        title={isLeadColumnFull ? `Lead intake capacity reached (${leadColumnUsed}/${leadsLimit}). Upgrade or archive leads to add new ones.` : undefined}
                        className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 font-bold text-xs rounded-xl transition-all cursor-pointer ${
                          isLeadColumnFull
                            ? 'bg-neutral-800 border border-neutral-700 text-neutral-400 hover:text-white hover:border-amber-500/50'
                            : 'bg-bg-surface border border-border text-text-primary hover:border-accent/50'
                        }`}
                      >
                        {isLeadColumnFull ? <Lock className="h-3.5 w-3.5 text-amber-500" /> : <Download className="h-3.5 w-3.5 rotate-180" />}
                        <span>Import CSV</span>
                        {isLeadColumnFull && (
                          <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                            Full
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowLeadImportArchive(true)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 font-bold text-xs rounded-xl transition-all cursor-pointer bg-bg-surface border border-border text-text-primary hover:border-accent/50 hover:text-accent"
                        title="Import Lead Qualification (.revos-lead) archive"
                      >
                        <Upload className="h-3.5 w-3.5 text-accent" />
                        <span>Import .revos-lead</span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <span className="inline-block text-[11px] font-mono text-text-secondary">
                        Save a campaign in Step 1 first, or restore directly from backup.
                      </span>
                      <div>
                        <button
                          type="button"
                          onClick={() => setShowLeadImportArchive(true)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-accent hover:underline cursor-pointer"
                        >
                          <Upload className="h-3 w-3" />
                          <span>Import exported .revos-lead archive</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <div className="relative">
              <button
                onClick={() => {
                  if (isLeadColumnFull) {
                    setQuotaModalStage('lead');
                    return;
                  }
                  setShowAddOptions(!showAddOptions);
                }}
                title={isLeadColumnFull ? `Lead intake capacity reached (${leadColumnUsed}/${leadsLimit}). Upgrade or archive leads to add new ones.` : undefined}
                className={`px-4 py-2 font-black text-xs rounded-xl transition-all shadow-md flex items-center gap-1.5 select-none justify-center whitespace-nowrap cursor-pointer ${
                  isLeadColumnFull
                    ? 'bg-neutral-800 border border-neutral-700 text-neutral-400 hover:text-white hover:border-amber-500/50'
                    : 'bg-accent text-black dark:text-black hover:opacity-90'
                }`}
              >
                {isLeadColumnFull ? <Lock className="h-4 w-4 text-amber-500" /> : <PlusCircle className="h-4 w-4" />}
                <span>Add New Lead</span>
                {isLeadColumnFull ? (
                  <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30">
                    Full
                  </span>
                ) : (
                  <ChevronDown className="h-3.5 w-3.5 ml-1 opacity-70" />
                )}
              </button>

              {showAddOptions && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setShowAddOptions(false)}
                  />
                  <div className="absolute right-0 mt-2 w-52 bg-bg-surface border border-border rounded-xl shadow-lg z-20 py-2 animate-in fade-in slide-in-from-top-2 duration-200">
                    <button
                      onClick={() => openManualAddLead('campaign')}
                      disabled={campaigns.length === 0}
                      title={campaigns.length === 0 ? 'Create a campaign first' : undefined}
                      className="w-full text-left px-4 py-2.5 text-xs font-bold text-text-primary hover:bg-bg-primary/50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Manual Add
                    </button>
                    <button
                      onClick={() => {
                        setShowAddOptions(false);
                        if (isLeadColumnFull) {
                          setQuotaModalStage('lead');
                          return;
                        }
                        setShowCsvImport(true);
                      }}
                      disabled={campaigns.length === 0}
                      title={campaigns.length === 0 ? 'Create a campaign first' : undefined}
                      className="w-full text-left px-4 py-2.5 text-xs font-bold text-text-primary hover:bg-bg-primary/50 disabled:opacity-45 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
                    >
                      <Download className="h-3.5 w-3.5 rotate-180" />
                      Import CSV
                    </button>
                    <button
                      onClick={() => {
                        setShowAddOptions(false);
                        setShowLeadImportArchive(true);
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs font-bold text-text-primary hover:bg-bg-primary/50 transition-colors flex items-center gap-2 border-t border-border/50 text-accent hover:text-accent cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5 text-accent" />
                      Import .revos-lead Archive
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-col lg:grid lg:grid-cols-12 gap-6">
          {/* Left Side: Campaigns Register List (Col 4) */}
          <div className="w-full lg:col-span-4 p-5 rounded-2xl bg-bg-surface border border-border flex flex-col shadow-sm">
            <div className="flex items-center justify-between border-b border-border pb-3.5 mb-4">
              <h3 className="font-bold text-[11px] sm:text-xs text-text-primary uppercase tracking-wider flex items-center gap-1.5">
                <FolderOpen className="h-4 w-4 text-accent" />
                Campaign Register
              </h3>
              <button
                onClick={() => { setSelectedCampaign(null); setView('campaign_config'); }}
                className="p-1.5 sm:p-2 rounded-lg bg-accent/10 border border-accent/20 hover:bg-accent hover:text-black hover:border-accent text-accent transition-all shrink-0"
                title="Initialize fresh qualification campaign"
              >
                <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
            </div>

            <div className="space-y-2.5 overflow-y-auto pr-1 max-h-[50vh] lg:max-h-[70vh]">
              {campaigns.map(c => (
                <div
                  key={c.id}
                  onClick={() => selectCampaign(c)}
                  className={`p-3.5 sm:p-4 rounded-xl border transition-all cursor-pointer text-left relative group ${
                    selectedCampaign?.id === c.id
                      ? 'bg-accent/10 border-accent text-accent'
                      : 'bg-bg-primary/60 border-border/80 text-text-secondary hover:border-text-secondary/25'
                  }`}
                >
                  <h4 className="text-xs sm:text-xs font-black leading-snug truncate">{c.name}</h4>
                  <span className="text-[9px] font-mono uppercase block mt-1 opacity-80 truncate">
                    {c.target_market || c.industry || 'No Market Specified'}
                  </span>
                </div>
              ))}
              {campaigns.length === 0 && !loading && (
                <div className="text-center p-6 text-xs text-text-secondary border border-dashed border-border rounded-xl space-y-2">
                  <p>No campaigns detected. Click the plus icon to start a new campaign.</p>
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowLeadImportArchive(true)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:underline cursor-pointer"
                    >
                      <Upload className="h-3 w-3" />
                      <span>Or import .revos-lead archive</span>
                    </button>
                  </div>
                </div>
              )}
              {loading && campaigns.length === 0 && (
                <div className="text-center p-6 text-xs text-text-secondary">
                  Loading campaigns...
                </div>
              )}
            </div>
          </div>

          {/* Right Side: Active Focus Sheet (Col 8) */}
          <div id="campaign-canvas-form-panel" className="w-full lg:col-span-8 flex flex-col min-w-0">
            {/* View Content area */}
            <div className="animate-in fade-in-30 duration-200">
              {renderMainContent()}
            </div>
          </div>
          </div>
        </div>
      ) : (
        /* Full-width Workspace Area (Col 12 equivalent) */
        <div className="w-full flex flex-col min-w-0">
          {/* View Content area */}
          <div className="animate-in fade-in-30 duration-200">
            {renderMainContent()}
          </div>
        </div>
      )}

      {showCsvImport && (
        <CsvImportModal
          campaigns={campaigns}
          leadCount={leadColumnUsed}
          leadLimit={leadsLimit}
          onClose={() => setShowCsvImport(false)}
          onImportComplete={(importedLeads) => {
            setLeads(prev => [...importedLeads, ...prev]);
            void refreshColumnCounts();
          }}
        />
      )}

      <LeadExportArchiveModal
        isOpen={showLeadExportArchive}
        leads={leads
          .filter((l) => !deletedLeadIds.includes(l.id))
          .map((lead) => {
            const leadQualResult = campaignQualResults.find((r) => r.lead_id === lead.id);
            let ticketFromDb: any = null;
            if (
              leadQualResult?.recommendations &&
              typeof leadQualResult.recommendations === 'object' &&
              !Array.isArray(leadQualResult.recommendations)
            ) {
              const recObj = leadQualResult.recommendations as any;
              if (recObj.handover_ticket) {
                ticketFromDb = recObj.handover_ticket;
              }
            }
            const stored = getScopedStorageItem(`mql_handover_${lead.id}`);
            let parsedStored: any = null;
            if (stored) {
              try {
                parsedStored = JSON.parse(stored);
              } catch {}
            }
            const hasHandover = !!(ticketFromDb || parsedStored);
            return {
              ...lead,
              handover_status: hasHandover ? ('Handover to Sales' as const) : lead.handover_status
            };
          })}
        campaigns={campaigns}
        qualificationResults={campaignQualResults}
        initialSelectedLeadIds={selectedLeadIds}
        onClose={() => setShowLeadExportArchive(false)}
        onArchiveRemoved={(removedLeadIds) => {
          setLeads((prev) => prev.filter((l) => !removedLeadIds.includes(l.id)));
          setDeletedLeadIds((prev) => prev.filter((id) => !removedLeadIds.includes(id)));
          setSelectedLeadIds((prev) => prev.filter((id) => !removedLeadIds.includes(id)));
          setCampaignQualResults((prev) => prev.filter((r) => !removedLeadIds.includes(r.lead_id)));
          void refreshColumnCounts();
        }}
      />

      <LeadImportArchiveModal
        isOpen={showLeadImportArchive}
        existingCampaigns={campaigns}
        userRole={profile?.role}
        onClose={() => setShowLeadImportArchive(false)}
        onImported={async () => {
          await loadInitialData();
        }}
      />

      <LeadQuotaExceededModal
        isOpen={quotaModalStage !== null}
        onClose={() => setQuotaModalStage(null)}
        stage={quotaModalStage || 'lead'}
        currentRole={profile?.role}
        used={leadColumnUsed}
        limit={leadsLimit}
        pipelineUsed={columnCounts?.active_deals_count}
        pipelineLimit={columnCounts?.pipeline_limit}
      />
    </div>
  );
};

