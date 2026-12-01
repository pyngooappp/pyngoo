import { lazy, Suspense, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Gem, TrendingUp, History, Sparkles, Award } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { diamondValue, isTurkishLang, useEconomyConfig } from '../utils/economy';

const WebWalletPayout = !__IS_IOS__ ? lazy(() => import('../components/WebWalletPayout')) : null;

const Wallet = () => {
  const { t, i18n } = useTranslation();
  const eco = useEconomyConfig();
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const isTr = isTurkishLang(i18n.language);

  const exchangeRate = diamondValue(isTr, eco);
  const hasReachedMilestone = (profile?.total_diamonds || 0) >= eco.minWithdrawDiamonds;
  const progressPercent = Math.min(100, Math.max(0, Math.round(((profile?.total_diamonds || 0) / eco.minWithdrawDiamonds) * 100)));

  const gifts = [
    { emoji: '🌹', name: t('gift_rose'), cost: 10, reward: 3, color: '#ff2d55' },
    { emoji: '☕', name: t('gift_coffee'), cost: 20, reward: 6, color: '#bcaaa4' },
    { emoji: '🍦', name: t('gift_icecream'), cost: 35, reward: 10, color: '#ff80ab' },
    { emoji: '🍫', name: t('gift_chocolate'), cost: 50, reward: 15, color: '#d7ccc8' },
    { emoji: '🧸', name: t('gift_bear'), cost: 100, reward: 30, color: '#ffb74d' },
    { emoji: '💐', name: t('gift_bouquet'), cost: 200, reward: 60, color: '#ba68c8' },
    { emoji: '💍', name: t('gift_diamond_ring'), cost: 350, reward: 105, color: '#4fc3f7' },
    { emoji: '👑', name: t('gift_crown'), cost: 500, reward: 150, color: '#ffd54f' },
    { emoji: '🏎️', name: t('gift_sportscar'), cost: 1000, reward: 300, color: '#ff1744' },
    { emoji: '🛥️', name: t('gift_yacht'), cost: 2000, reward: 600, color: '#00e5ff' },
    { emoji: '🚀', name: t('gift_rocket'), cost: 3000, reward: 900, color: '#7c4dff' },
    { emoji: '🏰', name: t('gift_castle'), cost: 5000, reward: 1500, color: '#ffab00' },
  ];

  const fetchProfile = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).single();
      if (data) setProfile(data);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  if (loading) {
    return <div style={{ color: 'white', textAlign: 'center', marginTop: '50px' }}>{t('wallet_loading')}</div>;
  }

  return (
    <div style={{ padding: '20px', paddingBottom: '140px', color: 'white', maxWidth: '500px', margin: '0 auto', fontFamily: 'Inter, sans-serif' }}>
      <h1 style={{ textAlign: 'center', marginBottom: '30px', fontWeight: '800', background: 'linear-gradient(to right, #e0c3fc 0%, #8ec5fc 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
        {t('wallet_title')}
      </h1>

      {/* Bakiye Kartı */}
      <div style={{
        background: 'linear-gradient(135deg, #1f1c2c 0%, #928DAB 100%)',
        borderRadius: '20px',
        padding: '30px',
        textAlign: 'center',
        boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
        marginBottom: '30px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <div style={{ position: 'absolute', top: '-20px', right: '-20px', opacity: 0.1 }}>
          <Gem size={150} />
        </div>
        <p style={{ margin: 0, fontSize: '1rem', color: 'rgba(255,255,255,0.8)' }}>{t('wallet_balance')}</p>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', marginTop: '10px' }}>
          <Gem size={36} color="#00f2fe" />
          <h2 style={{ margin: 0, fontSize: '3.5rem', fontWeight: 'bold' }}>
            {profile?.total_diamonds || 0}
          </h2>
        </div>
        {!__IS_IOS__ && (
          <div style={{ marginTop: '20px', background: 'rgba(0,0,0,0.3)', padding: '10px', borderRadius: '12px', display: 'inline-block' }}>
            <span style={{ fontSize: '1.2rem', fontWeight: 'bold', color: '#4caf50' }}>
              ≈ {isTr ? '' : '$'}{((profile?.total_diamonds || 0) * exchangeRate).toFixed(2)} {isTr ? '₺' : 'USD'}
            </span>
          </div>
        )}
      </div>

      {/* İlerleme / Seviye Kartı */}
      {!hasReachedMilestone ? (
        <div style={{
          background: 'linear-gradient(135deg, rgba(26, 26, 46, 0.95) 0%, rgba(15, 15, 26, 0.95) 100%)',
          border: '1.5px solid rgba(0, 242, 254, 0.35)',
          borderRadius: '24px',
          padding: '24px 20px',
          boxShadow: '0 8px 30px rgba(0,0,0,0.4)',
          marginBottom: '25px',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{
            position: 'absolute', top: '-40px', right: '-40px', width: '130px', height: '130px',
            background: 'radial-gradient(circle, rgba(0, 242, 254, 0.22) 0%, transparent 70%)',
            filter: 'blur(20px)', pointerEvents: 'none'
          }} />

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '40px', height: '40px', borderRadius: '14px',
                background: 'linear-gradient(135deg, #00f2fe, #4facfe)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 4px 15px rgba(0, 242, 254, 0.35)'
              }}>
                <Sparkles size={22} color="#000" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: '#fff' }}>
                  {t('wallet_locked_card_title')}
                </h3>
                <span style={{ fontSize: '0.74rem', color: '#00f2fe', fontWeight: '700' }}>
                  {t('wallet_status_milestone_target', 'Seviye 1 Barajı')}
                </span>
              </div>
            </div>
            <span style={{
              background: 'rgba(0, 242, 254, 0.12)', border: '1px solid rgba(0, 242, 254, 0.35)',
              color: '#00f2fe', fontSize: '0.82rem', fontWeight: '800', padding: '4px 12px', borderRadius: '12px'
            }}>
              %{progressPercent}
            </span>
          </div>

          <div style={{ marginBottom: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'rgba(255,255,255,0.7)', marginBottom: '8px' }}>
              <span>{t('wallet_progress_label', 'Mevcut İlerleme')}</span>
              <strong style={{ color: '#00f2fe' }}>{profile?.total_diamonds || 0} / {eco.minWithdrawDiamonds} 💎</strong>
            </div>
            <div style={{ width: '100%', height: '10px', background: 'rgba(255,255,255,0.08)', borderRadius: '10px', overflow: 'hidden' }}>
              <div style={{
                width: `${progressPercent}%`, height: '100%',
                background: 'linear-gradient(90deg, #00f2fe, #4facfe, #ffd700)',
                borderRadius: '10px', transition: 'width 0.4s ease',
                boxShadow: '0 0 10px rgba(0, 242, 254, 0.5)'
              }} />
            </div>
          </div>

          <div style={{
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
            borderRadius: '14px',
            padding: '14px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px'
          }}>
            <span style={{ fontSize: '1.25rem', lineHeight: 1, marginTop: '1px' }}>🎯</span>
            <p style={{ margin: 0, fontSize: '0.82rem', lineHeight: '1.45', color: 'rgba(255,255,255,0.85)' }}>
              {t('wallet_locked_card_desc')}
            </p>
          </div>

          <div style={{
            background: 'rgba(0, 242, 254, 0.05)',
            border: '1px dashed rgba(0, 242, 254, 0.25)',
            borderRadius: '14px',
            padding: '12px 14px'
          }}>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '0.82rem', color: '#00f2fe', fontWeight: '800' }}>
              {t('wallet_locked_how_to_earn')}
            </h4>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.78rem', color: 'rgba(255,255,255,0.75)', lineHeight: '1.5' }}>
              <li>{t('wallet_locked_tip_1')}</li>
              <li>{t('wallet_locked_tip_2')}</li>
            </ul>
          </div>
        </div>
      ) : __IS_IOS__ ? (
        <div style={{ background: '#1a1a2e', padding: '24px 20px', borderRadius: '20px', boxShadow: '0 4px 15px rgba(0,0,0,0.3)', marginBottom: '25px' }}>
          <h3 style={{ margin: '0 0 16px 0', display: 'flex', alignItems: 'center', gap: '10px', fontSize: '1.15rem' }}>
            <Award size={22} color="#00f2fe" />
            {t('wallet_creator_rewards_title', 'İçerik Üretici ve Yayıncı Programı')}
          </h3>
          <div style={{
            background: 'rgba(255, 215, 0, 0.08)',
            border: '1px solid rgba(255, 215, 0, 0.35)',
            borderRadius: '16px',
            padding: '16px',
            color: 'rgba(255,255,255,0.92)',
            fontSize: '0.84rem',
            lineHeight: '1.55',
            textAlign: 'center'
          }}>
            <p style={{ margin: 0, fontSize: '0.82rem', color: 'rgba(255,255,255,0.75)' }}>
              {t('wallet_creator_rewards_desc', 'Canlı yayın ve sohbetlerinizde topladığınız elmaslar profilinizde güvenle saklanır. Seviye hedeflerine ulaştıkça yeni rozetler ve yayıncı ayrıcalıkları kazanırsınız.')}
            </p>
          </div>
        </div>
      ) : null}

      {/* Web/Android Ödül Dağıtım Formu ve Geçmişi (iOS derlemesinden tamamen dışlanır) */}
      {WebWalletPayout && (
        <Suspense fallback={null}>
          <WebWalletPayout
            profile={profile}
            onProfileUpdate={setProfile}
            onRefreshProfile={fetchProfile}
            showForm={hasReachedMilestone}
          />
        </Suspense>
      )}

      {/* Kazanç Tablosu (12 Hediye Birebir Tam Liste - Kompakt Tasarım) */}
      <div style={{ background: '#1a1a2e', padding: '16px 14px', borderRadius: '18px', marginTop: '25px', marginBottom: '25px', boxShadow: '0 4px 15px rgba(0,0,0,0.3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '1rem' }}>🎁</span>
            <h4 style={{ margin: 0, color: 'white', fontSize: '0.92rem', fontWeight: 'bold' }}>
              {t('wallet_gift_earnings')}
            </h4>
          </div>
          <span style={{ fontSize: '0.72rem', color: 'rgba(255,255,255,0.5)', background: 'rgba(255,255,255,0.06)', padding: '2px 8px', borderRadius: '8px' }}>
            {t('wallet_gifts_count', { count: 12 })}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
          {gifts.map((g, i) => (
            <div
              key={i}
              style={{
                background: 'rgba(255,255,255,0.035)',
                padding: '8px 3px',
                borderRadius: '10px',
                textAlign: 'center',
                border: `1px solid ${g.color ? g.color + '25' : 'rgba(255,255,255,0.08)'}`,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                minWidth: 0
              }}
            >
              <div style={{ fontSize: '1.25rem', marginBottom: '2px', lineHeight: 1 }}>{g.emoji}</div>
              <div style={{ color: 'white', fontWeight: '600', fontSize: '0.70rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%', padding: '0 2px' }}>
                {g.name}
              </div>
              <div style={{ color: '#00f2fe', fontSize: '0.74rem', fontWeight: 'bold', marginTop: '2px' }}>
                +{g.reward} 💎
              </div>
              <div style={{ color: 'rgba(255, 215, 0, 0.75)', fontSize: '0.62rem', marginTop: '1px' }}>
                {g.cost} {t('gold_currency_label')}
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: '10px', background: 'rgba(76, 175, 80, 0.1)', border: '1px solid rgba(76, 175, 80, 0.2)', padding: '8px 10px', borderRadius: '10px', textAlign: 'center', color: '#4caf50', fontSize: '0.75rem', lineHeight: '1.35' }}>
          <strong>💡 {t('wallet_info_rate')}</strong>
        </div>
      </div>

      {/* Bilgilendirme */}
      <div style={{ marginTop: '20px', display: 'flex', gap: '15px', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '15px', background: 'rgba(255,255,255,0.05)', padding: '15px', borderRadius: '15px' }}>
          <TrendingUp size={24} color="#00f2fe" />
          <div>
            <h4 style={{ margin: '0 0 5px 0', color: 'white' }}>{t('wallet_how_title')}</h4>
            <p style={{ margin: 0, color: 'rgba(255,255,255,0.6)', fontSize: '0.9rem', lineHeight: '1.4' }}>
              {t('wallet_how_desc')}
            </p>
          </div>
        </div>
        {!__IS_IOS__ && (
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '15px', background: 'rgba(255,255,255,0.05)', padding: '15px', borderRadius: '15px' }}>
            <History size={24} color="#ffb75e" />
            <div>
              <h4 style={{ margin: '0 0 5px 0', color: 'white' }}>{t('wallet_process_title')}</h4>
              <p style={{ margin: 0, color: 'rgba(255,255,255,0.6)', fontSize: '0.9rem', lineHeight: '1.4' }}>
                {t('wallet_process_desc')}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Wallet;
