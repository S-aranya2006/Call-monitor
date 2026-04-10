import React, { useState, useEffect, useMemo } from 'react';
import { PARAM_TEMPLATES, PARAM_GROUPS, computeParameterScore, PROJECT_TYPE_OPTIONS, SERVICE_TYPE_OPTIONS, LOCATION_OPTIONS, PROCESS_OPTIONS, ALL_SCORABLE } from './constants';
import './AuditForm.css';

export default function AuditForm() {
    const [step, setStep] = useState(1);
    const [row, setRow] = useState(null);
    const [agents, setAgents] = useState([]);
    const [supervisors, setSupervisors] = useState([]);
    const [managers, setManagers] = useState([]);

    useEffect(() => {
        // Listen for initial data from the opener
        const handleMessage = (event) => {
            if (event.origin !== window.location.origin) return;
            if (event.data?.type === 'INIT_AUDIT') {
                let receivedRow = event.data.row;

                // Fallback for missing or incomplete parameterSelections
                if (!receivedRow.parameterSelections) receivedRow.parameterSelections = {};
                if (!receivedRow.totalScorable) receivedRow.totalScorable = ALL_SCORABLE;
                if (!receivedRow.monitoringDate) {
                    receivedRow.monitoringDate = new Date().toISOString().split('T')[0];
                }

                PARAM_TEMPLATES.forEach(p => {
                    if (!receivedRow.parameterSelections[p.key]) {
                        receivedRow.parameterSelections[p.key] = { choice: 'NA', must: (p.mustDo || []).map(() => false), shouldNot: (p.shouldNot || []).map(() => false) };
                    }
                    if (!receivedRow.parameterSelections[p.key].must) receivedRow.parameterSelections[p.key].must = (p.mustDo || []).map(() => false);
                    if (!receivedRow.parameterSelections[p.key].shouldNot) receivedRow.parameterSelections[p.key].shouldNot = (p.shouldNot || []).map(() => false);
                });

                setRow(receivedRow);
                setAgents(event.data.agents || []);
                setSupervisors(event.data.supervisors || []);
                setManagers(event.data.managers || []);
            }
        };

        window.addEventListener('message', handleMessage);

        // Notify opener that we are ready
        if (window.opener) {
            window.opener.postMessage({ type: 'AUDIT_FORM_READY' }, window.location.origin);
        }

        return () => window.removeEventListener('message', handleMessage);
    }, []);

    const scores = useMemo(() => {
        if (!row) return {};
        const res = {};
        PARAM_TEMPLATES.forEach(p => {
            res[p.key] = computeParameterScore(p, row.parameterSelections[p.key]);
        });
        return res;
    }, [row]);

    const stats = useMemo(() => {
        if (!row) return { totalScored: 0, qualityPercent: 0, feOrNonFe: 'Non-FE', fatalCount: 0 };

        let totalScored = 0;
        let isFatal = false;
        let fatalCount = 0;

        PARAM_TEMPLATES.forEach(p => {
            const score = scores[p.key];
            const sel = row.parameterSelections[p.key];

            let paramFatalCount = 0;
            if (p.fatalMust) {
                paramFatalCount += p.fatalMust.filter(idx => !sel.must[idx]).length;
            }
            if (p.fatalShould) {
                paramFatalCount += p.fatalShould.filter(idx => sel.shouldNot[idx]).length;
            }

            if (paramFatalCount > 0) {
                isFatal = true;
                fatalCount += paramFatalCount;
            }

            totalScored += score;
        });

        if (isFatal) totalScored = 0;
        const qualityPercent = (row.totalScorable > 0 ? (totalScored / row.totalScorable) * 100 : 0).toFixed(2);

        return { totalScored, qualityPercent, feOrNonFe: isFatal ? 'FE' : 'Non-FE', fatalCount };
    }, [row, scores]);

    const calculateTenure = (liveDate) => {
        if (!liveDate) return { days: '', months: '', slab: '' };
        const live = new Date(liveDate);
        const today = new Date();

        // Days = today - date of live
        const diffTime = Math.max(0, today - live);
        const days = Math.floor(diffTime / (1000 * 60 * 60 * 24));

        // Months = whole calendar months between date of live and today
        let months = (today.getFullYear() - live.getFullYear()) * 12 + (today.getMonth() - live.getMonth());
        if (today.getDate() < live.getDate()) months = Math.max(0, months - 1);

        // Slab: range-based buckets
        let slab = '';
        if (months < 1) slab = '< 1 Month';
        else if (months < 2) slab = '1 to 2 Months';
        else if (months < 3) slab = '2 to 3 Months';
        else if (months < 6) slab = '3 to 6 Months';
        else slab = '> 6 Months';

        return { days, months, slab };
    };

    useEffect(() => {
        if (row?.dateOfLive) {
            const { days, months, slab } = calculateTenure(row.dateOfLive);
            if (days !== row.tenureDays || months !== row.tenureMonths || slab !== row.tenureSlab) {
                setRow(prev => ({ ...prev, tenureDays: days, tenureMonths: months, tenureSlab: slab }));
            }
        }
    }, [row?.dateOfLive]);

    if (!row) return <div style={{ padding: '2rem', textAlign: 'center' }}>Loading Audit Form...</div>;

    const update = (key, val) => {
        let finalVal = val;
        if ((key === 'durationMinute' || key === 'durationSecond') && val !== '') {
            const num = parseInt(val, 10);
            if (!isNaN(num)) finalVal = Math.min(60, Math.max(1, num));
        }
        setRow(prev => ({ ...prev, [key]: finalVal }));
    };

    const updateAgent = (name) => {
        const agent = agents.find(a => a.realName === name);
        if (agent) {
            setRow(prev => ({
                ...prev,
                creRealName: agent.realName,
                creLoginId: agent.loginId,
                crePseudoName: agent.pseudoName || '',
                supervisor: agent.supervisor || '',
                manager: agent.manager || '',
                location: agent.location || '',
                dateOfJoining: agent.dateOfJoining || '',
                dateOfLive: agent.dateOfLive || '',
                tenureDays: agent.tenureDays || '',
                tenureMonths: agent.tenureMonths || '',
                tenureSlab: agent.tenureSlab || '',
                batch: agent.batch || '',
                process: agent.process || ''
            }));
        } else {
            setRow(prev => ({ ...prev, creRealName: name }));
        }
    };

    const toggleChk = (pKey, type, idx) => {
        setRow(prev => {
            const newSel = { ...prev.parameterSelections };
            const pSel = { ...newSel[pKey] };
            const arr = [...pSel[type]];
            arr[idx] = !arr[idx];
            pSel[type] = arr;
            newSel[pKey] = pSel;

            // Sync 'rude' field if the Rude/Sarcastic violation is toggled
            const isRudeViolation = pKey === 'politeness' && type === 'shouldNot' && idx === 2;

            return {
                ...prev,
                parameterSelections: newSel,
                rude: isRudeViolation ? (arr[idx] ? 'YES' : 'NO') : prev.rude
            };
        });
    };

    const formatMonthDate = (dateStr) => {
        if (!dateStr) return '';
        const date = new Date(dateStr);
        if (isNaN(date)) return '';
        const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        return `${date.getDate()}-${months[date.getMonth()]}-${date.getFullYear().toString().slice(-2)}`;
    };

    const save = () => {
        if (window.opener) {
            const paramScoresStr = PARAM_TEMPLATES.map(p => {
                const sc = scores[p.key] || 0;
                return `${p.label}: ${sc} / ${p.score}`;
            }).join('\n');

            window.opener.postMessage({
                type: 'SAVE_AUDIT',
                row: {
                    ...row,
                    totalScored: stats.totalScored,
                    qualityPercent: stats.qualityPercent,
                    feOrNonFe: stats.feOrNonFe,
                    fatalErrorCommitted: stats.fatalCount,
                    paramScoresStr: paramScoresStr
                }
            }, window.location.origin);
            window.close();
        } else {
            alert('Main window connection lost. Unable to save.');
        }
    };

    return (
        <div className="form-container">
            <div className="form-header">
                <div className="logo">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 11 12 14 22 4"></polyline>
                        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                    </svg>
                </div>
                <div className="title-area">
                    <h1>Call Audit Form</h1>
                    <p>Step {step} of 2: {step === 1 ? 'Agent & Call Details' : 'Scoring Matrix'}</p>
                </div>
                <div className="header-badges">
                    <div className="badge badge-id">Audit ID: #{row.srNo || row.id}</div>
                    <div className={`badge badge-fixed ${stats.feOrNonFe === 'FE' ? 'fe' : ''}`}>{stats.feOrNonFe}</div>
                </div>
            </div>

            {step === 1 && (
                <div className="step-content animate-in">
                    <div className="fields-grid sticky-fields">
                        <div className="field-group">
                            <label>CRE Real Name</label>
                            <select className="field-input highlight" value={row.creRealName || ''} onChange={(e) => updateAgent(e.target.value)}>
                                <option value="">-- Select Agent --</option>
                                {agents.map(a => <option key={a.realName} value={a.realName}>{a.realName}</option>)}
                            </select>
                        </div>
                        <div className="field-group">
                            <label>CRE Login ID</label>
                            <input className="field-input readonly" readOnly value={row.creLoginId || ''} />
                        </div>
                        <div className="field-group">
                            <label>CRE Pseudo Name</label>
                            <input className="field-input readonly" readOnly value={row.crePseudoName || ''} />
                        </div>
                        <div className="field-group">
                            <label>Supervisor</label>
                            <select className="field-input" value={row.supervisor || ''} onChange={(e) => update('supervisor', e.target.value)}>
                                <option value="">-- Select --</option>
                                {supervisors.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}
                            </select>
                        </div>
                        <div className="field-group">
                            <label>Manager</label>
                            <select className="field-input" value={row.manager || ''} onChange={(e) => update('manager', e.target.value)}>
                                <option value="">-- Select --</option>
                                {managers.map(m => <option key={m.name} value={m.name}>{m.name}</option>)}
                            </select>
                        </div>
                        <div className="field-group">
                            <label>Location</label>
                            <select className="field-input" value={row.location || ''} onChange={(e) => update('location', e.target.value)}>
                                <option value="">-- Select --</option>
                                {LOCATION_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                            </select>
                        </div>
                        <div className="field-group">
                            <label>Date of Joining</label>
                            <input type="date" className="field-input" value={row.dateOfJoining || ''} onChange={(e) => update('dateOfJoining', e.target.value)} />
                        </div>
                        <div className="field-group">
                            <label>Date of Live</label>
                            <input type="date" className="field-input" value={row.dateOfLive || ''} onChange={(e) => update('dateOfLive', e.target.value)} />
                        </div>
                        <div className="field-group">
                            <label>Tenure (Days)</label>
                            <input className="field-input readonly" readOnly value={row.tenureDays || ''} />
                        </div>
                        <div className="field-group">
                            <label>Tenure (Months)</label>
                            <input className="field-input readonly" readOnly value={row.tenureMonths || ''} />
                        </div>
                        <div className="field-group">
                            <label>Tenure Slab</label>
                            <input className="field-input readonly" readOnly value={row.tenureSlab || ''} />
                        </div>
                        <div className="field-group">
                            <label>Batch</label>
                            <input className="field-input readonly" readOnly value={row.batch || ''} />
                        </div>
                        <div className="field-group">
                            <label>Process</label>
                            <select className="field-input" value={row.process || ''} onChange={(e) => update('process', e.target.value)}>
                                <option value="">-- Select --</option>
                                {PROCESS_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                            </select>
                        </div>
                        <div className="field-group">
                            <label>Monitoring Person</label>
                            <input className="field-input" value={row.monitoringPerson || ''} onChange={(e) => update('monitoringPerson', e.target.value)} />
                        </div>
                        <div className="field-group">
                            <label>Date of Monitoring</label>
                            <input type="date" className="field-input" value={row.monitoringDate || ''} onChange={(e) => update('monitoringDate', e.target.value)} />
                        </div>
                        <div className="field-group">
                            <label>Client Name</label>
                            <input className="field-input" value={row.clientName || ''} onChange={(e) => update('clientName', e.target.value)} placeholder="Enter Name" />
                        </div>
                        <div className="field-group">
                            <label>Client Phone</label>
                            <input className="field-input" value={row.clientPhone || ''} onChange={(e) => update('clientPhone', e.target.value)} placeholder="Enter Number" />
                        </div>
                        <div className="field-group">
                            <label>Company Name</label>
                            <input className="field-input" value={row.companyName || ''} onChange={(e) => update('companyName', e.target.value)} placeholder="Enter Company Name" />
                        </div>
                        <div className="field-group">
                            <label>Project Type</label>
                            <select className="field-input" value={row.projectType || ''} onChange={(e) => update('projectType', e.target.value)}>
                                <option value="">-- Select --</option>
                                {PROJECT_TYPE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                            </select>
                        </div>
                        <div className="field-group">
                            <label>Service Type</label>
                            <select className="field-input" value={row.serviceType || ''} onChange={(e) => update('serviceType', e.target.value)}>
                                <option value="">-- Select --</option>
                                {SERVICE_TYPE_OPTIONS.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                            </select>
                        </div>
                        <div className="field-group">
                            <label>Call Date</label>
                            <input type="date" className="field-input" value={row.callDate || ''} onChange={(e) => update('callDate', e.target.value)} />
                        </div>
                        <div className="field-group">
                            <label>Duration (Min)</label>
                            <input type="number" className="field-input" min="1" max="60" value={row.durationMinute || ''} onChange={(e) => update('durationMinute', e.target.value)} />
                        </div>
                        <div className="field-group">
                            <label>Duration (Sec)</label>
                            <input type="number" className="field-input" min="1" max="60" value={row.durationSecond || ''} onChange={(e) => update('durationSecond', e.target.value)} />
                        </div>
                        <div className="field-group">
                            <label>Observation</label>
                            <input
                                className="field-input"
                                type="text"
                                value={row.observation || ''}
                                onChange={(e) => update('observation', e.target.value)}
                                placeholder="Enter Observation"
                            />
                        </div>
                    </div>
                </div>
            )}

            {step === 2 && (
                <div className="step-content animate-in">
                    <table className="param-table">
                        <thead>
                            <tr>
                                <th style={{ width: '200px' }}>Parameter</th>
                                <th style={{ width: '80px', textAlign: 'center' }}>Max</th>
                                <th>Must Do</th>
                                <th>Should Not Do</th>
                                <th style={{ width: '120px' }}>Score</th>
                            </tr>
                        </thead>
                        <tbody>
                            {PARAM_GROUPS.map(group => {
                                const groupParams = PARAM_TEMPLATES.filter(p => p.group === group.id);
                                const groupMax = groupParams.reduce((acc, p) => acc + p.score, 0);
                                const groupPoints = groupParams.reduce((acc, p) => acc + scores[p.key], 0);

                                return (
                                    <React.Fragment key={group.id}>
                                        {groupParams.map(p => (
                                            <tr key={p.key} className="param-row">
                                                <td>
                                                    <div className="param-name">
                                                        <span className="tip-target" data-tooltip={p.label}>{p.label}</span>
                                                        <span>{group.label}</span>
                                                    </div>
                                                </td>
                                                <td className="max-pt">{p.score}</td>
                                                <td className="criteria-col">
                                                    <h5>Checklist</h5>
                                                    <div className="crit-list">
                                                        {p.mustDo.map((m, i) => (
                                                            <label key={i} className={`crit-item ${p.fatalMust?.includes(i) ? 'fatal-violation' : ''}`}>
                                                                <input type="checkbox" checked={!!row.parameterSelections[p.key].must[i]} onChange={() => toggleChk(p.key, 'must', i)} />
                                                                <span>{m}{p.fatalMust?.includes(i) ? ' (F)' : ''}</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td className="criteria-col">
                                                    <h5>Violations</h5>
                                                    <div className="crit-list">
                                                        {(p.shouldNot || []).map((m, i) => (
                                                            <label key={i} className={`crit-item ${p.fatalShould?.includes(i) ? 'fatal-violation' : ''}`}>
                                                                <input type="checkbox" checked={!!row.parameterSelections[p.key].shouldNot[i]} onChange={() => toggleChk(p.key, 'shouldNot', i)} />
                                                                <span>{m}{p.fatalShould?.includes(i) ? ' (F)' : ''}</span>
                                                            </label>
                                                        ))}
                                                    </div>
                                                </td>
                                                <td className="score-earned">
                                                    <div className={`score-pill ${scores[p.key] === 0 ? 'zero' : ''}`}>{scores[p.key]} / {p.score}</div>
                                                </td>
                                            </tr>
                                        ))}
                                        <tr className="subtotal-row">
                                            <td colSpan="4">{group.label} Section Subtotal</td>
                                            <td className="subtotal-val">{groupPoints} / {groupMax}</td>
                                        </tr>
                                    </React.Fragment>
                                );
                            })}
                        </tbody>
                    </table>

                    <div className="footer-summary">
                        <div className="summary-box">
                            <label>Total Scorable</label>
                            <span>{row.totalScorable}</span>
                        </div>
                        <div className="summary-box">
                            <label>Total Scored</label>
                            <span style={{ color: stats.feOrNonFe === 'FE' ? '#dc2626' : 'var(--burgundy)' }}>{stats.totalScored}</span>
                        </div>
                        <div className="summary-box">
                            <label>Quality Percentage</label>
                            <span className={`quality-perc ${stats.qualityPercent < 90 ? 'red' : ''}`}>{stats.qualityPercent}%</span>
                        </div>
                    </div>
                </div>
            )}

            <div className="form-actions">
                {step === 1 ? (
                    <>
                        <button className="btn-discard" onClick={() => window.close()}>Discard Audit</button>
                        <button className="btn-save" onClick={() => setStep(2)}>Next: Scoring Matrix &rarr;</button>
                    </>
                ) : (
                    <>
                        <button className="btn-discard" style={{ background: '#f1f5f9', color: '#444' }} onClick={() => setStep(1)}>&larr; Back to Details</button>
                        <button className="btn-save" onClick={save}>Save Final Audit</button>
                    </>
                )}
            </div>
        </div>
    );
}
