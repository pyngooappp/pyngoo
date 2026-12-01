import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Gem, CheckCircle2, Clock, Award, Building2, CreditCard, Globe, Coins } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { sendTelegramAlert } from '../utils/telegramAlert';
import { logTransaction } from '../utils/transactionService';
import { diamondValue, isTurkishLang, useEconomyConfig } from '../utils/economy';

type PayoutMethod = 'bank' | 'crypto' | 'paypal' | 'swift';

interface WebWalletPayoutProps {
  profile: any;
  onProfileUpdate: (updated: any) => void;
  onRefreshProfile: () => void;
  showForm: boolean;
}

export default function WebWalletPayout({
  profile,
  onProfileUpdate,
  onRefreshProfile,
  showForm,
}: WebWalletPayoutProps) {
  const { t, i18n } = useTranslation();
  const eco = useEconomyConfig();
  const isTr = isTurkishLang(i18n.language);
  const exchangeRate = diamondValue(isTr, eco);

  const [submitting, setSubmitting] = useState(false);
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>(isTr ? 'bank' : 'crypto');
  const [fullName, setFullName] = useState('');
  const [iban, setIban] = useState('');
  const [cryptoAddress, setCryptoAddress] = useState('');
  const [paypalEmail, setPaypalEmail] = useState('');
  const [swiftBank, setSwiftBank] = useState('');
  const [swiftCode, setSwiftCode] = useState('');
  const [swiftIban, setSwiftIban] = useState('');
  const [amount, setAmount] = useState<number | ''>('');
  const [successMessage, setSuccessMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [withdrawalHistory, setWithdrawalHistory] = useState<any[]>([]);

  const fetchWithdrawalHistory = async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const { data } = await supabase
        .from('withdrawal_requests')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false });
      if (data) setWithdrawalHistory(data);
    } catch (_) {}
  };

  useEffect(() => {
    fetchWithdrawalHistory();
  }, []);

  useEffect(() => {
    if (!profile?.id) return;
    const channel = supabase.channel(`wallet_user_${profile.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'withdrawal_requests',
        filter: `user_id=eq.${profile.id}`
      }, () => {
        fetchWithdrawalHistory();
        onRefreshProfile();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile?.id]);

  const handleWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!profile) return;

    const withdrawAmount = Number(amount);

    if (withdrawAmount < eco.minWithdrawDiamonds) {
      setErrorMessage(t('wallet_min_amount_err'));
      return;
    }

    if (submitting) return;

    if (withdrawAmount > (profile.total_diamonds || 0)) {
      setErrorMessage(t('wallet_insufficient_err'));
      return;
    }

    if (!fullName.trim()) {
      setErrorMessage(payoutMethod === 'crypto' ? t('wallet_recipient_name_crypto') : t('wallet_recipient_name'));
      return;
    }

    let formattedTransferInfo = '';
    if (payoutMethod === 'bank') {
      if (!iban.trim()) {
        setErrorMessage(t('wallet_iban'));
        return;
      }
      formattedTransferInfo = iban.trim();
    } else if (payoutMethod === 'crypto') {
      const cleanAddr = cryptoAddress.trim();
      if (!cleanAddr || cleanAddr.length < 25) {
        setErrorMessage(t('wallet_crypto_address_label'));
        return;
      }
      formattedTransferInfo = `[USDT-TRC20] ${cleanAddr}`;
    } else if (payoutMethod === 'paypal') {
      const cleanEmail = paypalEmail.trim();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        setErrorMessage(t('wallet_paypal_email_label'));
        return;
      }
      formattedTransferInfo = `[PayPal/Wise] ${cleanEmail}`;
    } else if (payoutMethod === 'swift') {
      if (!swiftBank.trim() || !swiftCode.trim() || !swiftIban.trim()) {
        setErrorMessage(t('wallet_swift_bank_label'));
        return;
      }
      formattedTransferInfo = `[SWIFT: ${swiftCode.trim().toUpperCase()}] Bank: ${swiftBank.trim()} | IBAN/Acc: ${swiftIban.trim()}`;
    }

    setSubmitting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setSubmitting(false);
        return;
      }

      const { data: rpcRes, error: rpcErr } = await supabase.rpc('request_diamond_withdrawal', {
        p_amount_diamonds: withdrawAmount,
        p_currency: isTr ? 'TRY' : 'USD',
        p_iban: formattedTransferInfo,
        p_full_name: fullName.trim()
      });
      if (rpcErr || !rpcRes?.success) {
        const errKeys: Record<string, string> = {
          min_amount: 'wallet_min_amount_err',
          insufficient: 'wallet_insufficient_err',
          pending_exists: 'wallet_err_pending_exists'
        };
        throw new Error(t(errKeys[String(rpcRes?.error || '')] || 'wallet_err_deduct_failed'));
      }
      const moneyAmount = Number(rpcRes.amount);
      const newDiamondBalance = Number(rpcRes.new_balance);

      onProfileUpdate({ ...profile, total_diamonds: newDiamondBalance });
      logTransaction(session.user.id, -withdrawAmount, 'withdraw_request', {
        iban: formattedTransferInfo,
        fullName: fullName.trim(),
        payoutMethod,
        currencyAmount: moneyAmount
      });

      try {
        const dateStr = new Date().toLocaleDateString('tr-TR');
        const timeStr = new Date().toLocaleTimeString('tr-TR');
        const methodLabels: Record<PayoutMethod, string> = {
          bank: '🏦 Banka IBAN',
          crypto: '💎 Kripto (USDT TRC-20)',
          paypal: '💳 PayPal / Wise',
          swift: '🌍 Uluslararası SWIFT'
        };
        const tgMsg = `
💸 <b>YENİ İÇERİK ÜRETİCİ ÖDÜL TALEBİ!</b> 💎

👤 <b>Yayıncı:</b> ${fullName.trim()} (@${profile.display_name || 'Kullanıcı'})
💎 <b>Çekilen Elmas:</b> ${withdrawAmount.toLocaleString()} 💎
💵 <b>Ödenecek Tutar:</b> ${isTr ? '' : '$'}${moneyAmount.toFixed(2)}${isTr ? ' ₺' : ''}
💳 <b>Yöntem:</b> ${methodLabels[payoutMethod]}
🏦 <b>Hesap/Adres:</b> <code>${formattedTransferInfo}</code>
✍️ <b>Hak Sahibi:</b> ${fullName.trim()}
📅 <b>Tarih:</b> ${dateStr} • ${timeStr}
⏳ <b>Durum:</b> 🟡 İşleme Alındı (Moderatör Onayı Bekliyor)

<i>Moderatör panelinden 'Para Çekim Talepleri' sekmesinden kontrol edip onaylayabilirsiniz.</i>
        `.trim();
        sendTelegramAlert(tgMsg).catch(() => {});
      } catch (_) {}

      setSuccessMessage(t('wallet_request_success_with_tracking', { amount: `${isTr ? '' : '$'}${moneyAmount.toFixed(2)}${isTr ? ' ₺' : ''}` }));
      setAmount('');
      fetchWithdrawalHistory();
    } catch (error: any) {
      setErrorMessage(error.message || 'Error occurred');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {showForm && (
        <div style={{ background: '#1a1a2e', padding: '24px 20px', borderRadius: '20px', boxShadow: '0 4px 15px rgba(0,0,0,0.3)', marginBottom: '25px' }}>
          <h3 style={{ margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.15rem' }}>
            <Award size={22} color="#00f2fe" />
            {t('wallet_withdraw_btn')}
          </h3>

          <div style={{
            background: 'linear-gradient(135deg, rgba(46, 204, 113, 0.12) 0%, rgba(0, 242, 254, 0.08) 100%)',
            border: '1px solid rgba(46, 204, 113, 0.35)',
            borderRadius: '12px',
            padding: '12px 14px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <span style={{ fontSize: '1.25rem', lineHeight: 1 }}>✅</span>
            <div style={{ fontSize: '0.82rem', lineHeight: '1.4', color: '#d4f8e8' }}>
              <strong style={{ color: '#2ecc71', display: 'block', marginBottom: '2px' }}>
                {t('wallet_requirement_met')}
              </strong>
              {t('wallet_threshold_reached')}
            </div>
          </div>

          {successMessage && (
            <div style={{ background: 'rgba(46, 204, 113, 0.12)', padding: '14px', borderRadius: '12px', border: '1px solid #2ecc71', marginBottom: '18px', display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
              <CheckCircle2 color="#2ecc71" size={22} style={{ flexShrink: 0, marginTop: '2px' }} />
              <p style={{ color: '#2ecc71', margin: 0, fontWeight: '600', fontSize: '0.86rem', lineHeight: '1.4' }}>{successMessage}</p>
            </div>
          )}

          {errorMessage && (
            <div style={{ background: 'rgba(255, 107, 107, 0.1)', padding: '14px', borderRadius: '12px', border: '1px solid #ff6b6b', marginBottom: '18px' }}>
              <p style={{ color: '#ff6b6b', margin: 0, fontSize: '0.86rem' }}>{errorMessage}</p>
            </div>
          )}

          <form onSubmit={handleWithdrawal} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <label style={{ display: 'block', marginBottom: '8px', color: 'rgba(255,255,255,0.85)', fontSize: '0.85rem', fontWeight: '700' }}>
                {t('wallet_method_title')}
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                {([
                  { id: 'bank', name: t('wallet_method_bank'), icon: Building2 },
                  { id: 'crypto', name: t('wallet_method_crypto'), icon: Coins },
                  { id: 'paypal', name: t('wallet_method_paypal'), icon: CreditCard },
                  { id: 'swift', name: t('wallet_method_swift'), icon: Globe }
                ] as const).map((m) => {
                  const active = payoutMethod === m.id;
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPayoutMethod(m.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '10px 12px',
                        borderRadius: '12px',
                        background: active ? 'linear-gradient(135deg, rgba(0, 242, 254, 0.22) 0%, rgba(79, 172, 254, 0.22) 100%)' : 'rgba(255,255,255,0.04)',
                        border: active ? '1.5px solid #00f2fe' : '1px solid rgba(255,255,255,0.08)',
                        color: active ? '#00f2fe' : 'rgba(255,255,255,0.7)',
                        cursor: 'pointer',
                        fontWeight: active ? '700' : '500',
                        fontSize: '0.82rem',
                        transition: 'all 0.2s ease',
                        textAlign: 'left'
                      }}
                    >
                      <Icon size={16} color={active ? '#00f2fe' : 'rgba(255,255,255,0.5)'} style={{ flexShrink: 0 }} />
                      <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label style={{ display: 'block', marginBottom: '5px', color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem' }}>
                {payoutMethod === 'crypto' ? t('wallet_recipient_name_crypto') : t('wallet_recipient_name')}
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={payoutMethod === 'crypto' ? 'Name or Alias' : 'Full Name'}
                style={{ width: '100%', padding: '12px 15px', borderRadius: '10px', border: 'none', background: '#0f0f1a', color: 'white', boxSizing: 'border-box', fontSize: '0.9rem' }}
              />
            </div>

            {payoutMethod === 'bank' && (
              <div>
                <label style={{ display: 'block', marginBottom: '5px', color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem' }}>{t('wallet_iban')}</label>
                <input
                  type="text"
                  required
                  value={iban}
                  onChange={(e) => setIban(e.target.value)}
                  placeholder="TR00 0000 0000..."
                  style={{ width: '100%', padding: '12px 15px', borderRadius: '10px', border: 'none', background: '#0f0f1a', color: 'white', boxSizing: 'border-box', fontSize: '0.9rem' }}
                />
              </div>
            )}

            {payoutMethod === 'crypto' && (
              <div>
                <label style={{ display: 'block', marginBottom: '5px', color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem' }}>
                  {t('wallet_crypto_address_label')}
                </label>
                <input
                  type="text"
                  required
                  value={cryptoAddress}
                  onChange={(e) => setCryptoAddress(e.target.value)}
                  placeholder={t('wallet_crypto_address_ph')}
                  style={{ width: '100%', padding: '12px 15px', borderRadius: '10px', border: 'none', background: '#0f0f1a', color: 'white', boxSizing: 'border-box', fontSize: '0.88rem' }}
                />
                <div style={{ marginTop: '6px', fontSize: '0.78rem', color: '#00f2fe', opacity: 0.9 }}>
                  {t('wallet_crypto_hint')}
                </div>
              </div>
            )}

            {payoutMethod === 'paypal' && (
              <div>
                <label style={{ display: 'block', marginBottom: '5px', color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem' }}>
                  {t('wallet_paypal_email_label')}
                </label>
                <input
                  type="email"
                  required
                  value={paypalEmail}
                  onChange={(e) => setPaypalEmail(e.target.value)}
                  placeholder={t('wallet_paypal_email_ph')}
                  style={{ width: '100%', padding: '12px 15px', borderRadius: '10px', border: 'none', background: '#0f0f1a', color: 'white', boxSizing: 'border-box', fontSize: '0.9rem' }}
                />
                <div style={{ marginTop: '6px', fontSize: '0.78rem', color: '#00f2fe', opacity: 0.9 }}>
                  {t('wallet_paypal_hint')}
                </div>
              </div>
            )}

            {payoutMethod === 'swift' && (
              <>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem' }}>
                    {t('wallet_swift_bank_label')}
                  </label>
                  <input
                    type="text"
                    required
                    value={swiftBank}
                    onChange={(e) => setSwiftBank(e.target.value)}
                    placeholder={t('wallet_swift_bank_ph')}
                    style={{ width: '100%', padding: '12px 15px', borderRadius: '10px', border: 'none', background: '#0f0f1a', color: 'white', boxSizing: 'border-box', fontSize: '0.9rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem' }}>
                    {t('wallet_swift_code_label')}
                  </label>
                  <input
                    type="text"
                    required
                    value={swiftCode}
                    onChange={(e) => setSwiftCode(e.target.value.toUpperCase())}
                    placeholder={t('wallet_swift_code_ph')}
                    style={{ width: '100%', padding: '12px 15px', borderRadius: '10px', border: 'none', background: '#0f0f1a', color: 'white', boxSizing: 'border-box', fontSize: '0.9rem' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem' }}>
                    {t('wallet_swift_iban_label')}
                  </label>
                  <input
                    type="text"
                    required
                    value={swiftIban}
                    onChange={(e) => setSwiftIban(e.target.value)}
                    placeholder={t('wallet_swift_iban_ph')}
                    style={{ width: '100%', padding: '12px 15px', borderRadius: '10px', border: 'none', background: '#0f0f1a', color: 'white', boxSizing: 'border-box', fontSize: '0.9rem' }}
                  />
                </div>
                <div style={{ marginTop: '2px', fontSize: '0.78rem', color: '#00f2fe', opacity: 0.9 }}>
                  {t('wallet_swift_hint')}
                </div>
              </>
            )}

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                <label style={{ color: 'rgba(255,255,255,0.7)', fontSize: '0.85rem' }}>{t('wallet_amount')}</label>
                {Number(amount) >= eco.minWithdrawDiamonds && (
                  <span style={{ fontSize: '0.8rem', color: '#4caf50', fontWeight: 'bold' }}>
                    ≈ {isTr ? '' : '$'}{((Number(amount) || 0) * exchangeRate).toFixed(2)} {isTr ? '₺' : 'USD'}
                  </span>
                )}
              </div>
              <input
                type="number"
                required
                min={eco.minWithdrawDiamonds}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                placeholder={`Min. ${eco.minWithdrawDiamonds}`}
                style={{ width: '100%', padding: '12px 15px', borderRadius: '10px', border: 'none', background: '#0f0f1a', color: 'white', boxSizing: 'border-box', fontSize: '0.9rem' }}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              style={{
                background: submitting ? 'rgba(255,255,255,0.2)' : 'linear-gradient(to right, #00f2fe, #4facfe)',
                color: '#000', border: 'none', padding: '14px', borderRadius: '10px',
                fontWeight: '900', fontSize: '1.05rem', cursor: submitting ? 'not-allowed' : 'pointer', marginTop: '6px',
                boxShadow: '0 4px 15px rgba(0, 242, 254, 0.4)'
              }}
            >
              {submitting ? '...' : t('wallet_submit')}
            </button>

            <div style={{
              marginTop: '4px',
              background: 'rgba(0, 242, 254, 0.06)',
              border: '1px dashed rgba(0, 242, 254, 0.25)',
              borderRadius: '10px',
              padding: '10px 12px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '0.78rem',
              color: '#a0e7ff',
              lineHeight: '1.35'
            }}>
              <span style={{ fontSize: '1rem', flexShrink: 0 }}>ℹ️</span>
              <span>{t('wallet_withdraw_track_hint')}</span>
            </div>
          </form>
        </div>
      )}

      {/* Çekim Taleplerim ve Canlı Süreç Takibi */}
      <div style={{ marginTop: '30px', background: '#1a1a2e', padding: '24px', borderRadius: '20px', boxShadow: '0 4px 15px rgba(0,0,0,0.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', fontSize: '1.1rem', color: '#fff' }}>
            <Clock size={20} color="#00f2fe" />
            {t('wallet_history_title')}
          </h3>
          <span style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.5)', background: 'rgba(255,255,255,0.06)', padding: '3px 10px', borderRadius: '10px' }}>
            {t('wallet_requests_count', { count: withdrawalHistory.length })}
          </span>
        </div>

        {withdrawalHistory.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '25px 10px', color: 'rgba(255,255,255,0.4)', fontSize: '0.88rem' }}>
            <Gem size={32} style={{ opacity: 0.3, marginBottom: '8px' }} />
            <p style={{ margin: 0 }}>{t('wallet_no_history')}</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {withdrawalHistory.map((item) => {
              const status = item.status || 'pending';
              const isPending = status === 'pending';
              const isApproved = status === 'approved';
              const isCompleted = status === 'completed';
              const isRejected = status === 'rejected';

              const statusBadgeConfig = isPending
                ? { bg: 'rgba(241, 196, 15, 0.15)', border: '#f1c40f', color: '#f1c40f', text: t('wallet_status_pending'), desc: t('wallet_status_pending_desc'), icon: '⏳' }
                : isApproved
                ? { bg: 'rgba(52, 152, 219, 0.15)', border: '#3498db', color: '#3498db', text: t('wallet_status_approved'), desc: t('wallet_status_approved_desc'), icon: '🔄' }
                : isCompleted
                ? { bg: 'rgba(46, 204, 113, 0.15)', border: '#2ecc71', color: '#2ecc71', text: t('wallet_status_completed'), desc: t('wallet_status_completed_desc'), icon: '✅' }
                : { bg: 'rgba(231, 76, 60, 0.15)', border: '#e74c3c', color: '#e74c3c', text: t('wallet_status_rejected'), desc: t('wallet_status_rejected_desc'), icon: '❌' };

              const createdDate = new Date(item.created_at).toLocaleDateString(isTr ? 'tr-TR' : 'en-US');
              const createdTime = new Date(item.created_at).toLocaleTimeString(isTr ? 'tr-TR' : 'en-US', { hour: '2-digit', minute: '2-digit' });

              return (
                <div
                  key={item.id}
                  style={{
                    background: 'rgba(255,255,255,0.03)',
                    border: `1px solid ${isCompleted ? 'rgba(46,204,113,0.35)' : isApproved ? 'rgba(52,152,219,0.35)' : 'rgba(255,255,255,0.08)'}`,
                    borderRadius: '16px',
                    padding: '16px',
                    position: 'relative'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                    <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.5)' }}>
                      📅 {createdDate} • {createdTime}
                    </div>
                    <div style={{
                      background: statusBadgeConfig.bg,
                      border: `1px solid ${statusBadgeConfig.border}`,
                      color: statusBadgeConfig.color,
                      fontSize: '0.76rem',
                      fontWeight: '800',
                      padding: '4px 10px',
                      borderRadius: '12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}>
                      <span>{statusBadgeConfig.icon}</span>
                      <span>{statusBadgeConfig.text}</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '8px' }}>
                    <div>
                      <span style={{ fontSize: '1.25rem', fontWeight: '900', color: '#fff' }}>
                        {item.currency === 'USD' ? '$' : ''}{Number(item.amount_currency).toFixed(2)}{item.currency === 'USD' ? '' : ' ₺'}
                      </span>
                      <span style={{ fontSize: '0.84rem', color: '#00f2fe', marginLeft: '8px', fontWeight: '700' }}>
                        ({item.amount_diamonds} 💎)
                      </span>
                    </div>
                  </div>

                  <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.6)', marginBottom: '12px' }}>
                    🏦 <span style={{ color: 'rgba(255,255,255,0.85)', fontWeight: '600' }}>{item.full_name}</span> • <code>{item.iban}</code>
                  </div>

                  {!isRejected ? (
                    <div style={{ marginTop: '10px', background: 'rgba(0,0,0,0.25)', padding: '12px 14px', borderRadius: '12px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', position: 'relative', marginBottom: '8px' }}>
                        <div style={{ position: 'absolute', top: '10px', left: '20px', right: '20px', height: '2px', background: 'rgba(255,255,255,0.1)', zIndex: 0 }} />
                        <div style={{
                          position: 'absolute', top: '10px', left: '20px',
                          width: isCompleted ? 'calc(100% - 40px)' : isApproved ? 'calc(50% - 20px)' : '0%',
                          height: '2px',
                          background: isCompleted ? '#2ecc71' : '#3498db',
                          transition: 'width 0.4s ease',
                          zIndex: 1
                        }} />

                        <div style={{ zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                          <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: '#f1c40f', color: '#000', fontSize: '0.72rem', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>✓</div>
                          <span style={{ fontSize: '0.70rem', color: '#f1c40f', fontWeight: '700', marginTop: '4px' }}>1. {t('wallet_status_pending')}</span>
                        </div>

                        <div style={{ zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                          <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: isApproved || isCompleted ? '#3498db' : 'rgba(255,255,255,0.2)', color: '#fff', fontSize: '0.72rem', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
                            {isApproved || isCompleted ? '✓' : '2'}
                          </div>
                          <span style={{ fontSize: '0.70rem', color: isApproved || isCompleted ? '#3498db' : 'rgba(255,255,255,0.4)', fontWeight: '700', marginTop: '4px' }}>2. {t('wallet_step_approved')}</span>
                        </div>

                        <div style={{ zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                          <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: isCompleted ? '#2ecc71' : 'rgba(255,255,255,0.2)', color: '#fff', fontSize: '0.72rem', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold' }}>
                            {isCompleted ? '✓' : '3'}
                          </div>
                          <span style={{ fontSize: '0.70rem', color: isCompleted ? '#2ecc71' : 'rgba(255,255,255,0.4)', fontWeight: '700', marginTop: '4px' }}>3. {t('wallet_status_completed')}</span>
                        </div>
                      </div>

                      <div style={{ fontSize: '0.76rem', color: statusBadgeConfig.color, textAlign: 'center', marginTop: '6px', fontWeight: '600' }}>
                        {statusBadgeConfig.desc}
                      </div>
                    </div>
                  ) : (
                    <div style={{ background: 'rgba(231, 76, 60, 0.12)', border: '1px solid rgba(231, 76, 60, 0.3)', padding: '10px 14px', borderRadius: '12px', color: '#e74c3c', fontSize: '0.78rem' }}>
                      {statusBadgeConfig.desc}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

