import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabase';

type Theme = 'light' | 'dark';
export type HeroBackgroundType = 'galaxy' | 'meteor';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  heroBackground: HeroBackgroundType;
  setHeroBackground: (bg: HeroBackgroundType) => void;
  meteorDensity: number;
  setMeteorDensity: (val: number) => void;
  meteorSpeed: number;
  setMeteorSpeed: (val: number) => void;
  galaxyStarSpeed: number;
  setGalaxyStarSpeed: (val: number) => void;
  galaxyDensity: number;
  setGalaxyDensity: (val: number) => void;
  galaxyGlowIntensity: number;
  setGalaxyGlowIntensity: (val: number) => void;
  galaxySaturation: number;
  setGalaxySaturation: (val: number) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const safeGetStorageItem = (key: string): string | null => {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(key) : null;
  } catch {
    return null;
  }
};

const safeSetStorageItem = (key: string, value: string): void => {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage access errors in sandboxed iframes or strict privacy modes
  }
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = safeGetStorageItem('theme');
    return saved === 'light' || saved === 'dark' ? saved : 'dark';
  });

  const [heroBackground, setHeroBackgroundState] = useState<HeroBackgroundType>(() => {
    const saved = safeGetStorageItem('heroBackground');
    return saved === 'galaxy' || saved === 'meteor' ? saved : 'galaxy';
  });

  const [meteorDensity, setMeteorDensityState] = useState<number>(() => {
    const saved = safeGetStorageItem('meteorDensity');
    const parsed = saved ? parseFloat(saved) : NaN;
    return Number.isFinite(parsed) ? parsed : 6.0;
  });

  const [meteorSpeed, setMeteorSpeedState] = useState<number>(() => {
    const saved = safeGetStorageItem('meteorSpeed');
    const parsed = saved ? parseFloat(saved) : NaN;
    return Number.isFinite(parsed) ? parsed : 0.5;
  });

  const [galaxyStarSpeed, setGalaxyStarSpeedState] = useState<number>(() => {
    const saved = safeGetStorageItem('galaxyStarSpeed');
    const parsed = saved ? parseFloat(saved) : NaN;
    return Number.isFinite(parsed) ? parsed : 0.95;
  });

  const [galaxyDensity, setGalaxyDensityState] = useState<number>(() => {
    const saved = safeGetStorageItem('galaxyDensity');
    const parsed = saved ? parseFloat(saved) : NaN;
    return Number.isFinite(parsed) ? parsed : 0.9;
  });

  const [galaxyGlowIntensity, setGalaxyGlowIntensityState] = useState<number>(() => {
    const saved = safeGetStorageItem('galaxyGlowIntensity');
    const parsed = saved ? parseFloat(saved) : NaN;
    return Number.isFinite(parsed) ? parsed : 0.15;
  });

  const [galaxySaturation, setGalaxySaturationState] = useState<number>(() => {
    const saved = safeGetStorageItem('galaxySaturation');
    const parsed = saved ? parseFloat(saved) : NaN;
    return Number.isFinite(parsed) ? parsed : 0.0;
  });

  const pendingUpdatesRef = useRef<any>({});
  const debounceTimeoutRef = useRef<any>(null);

  const queueDbUpdate = (updates: any) => {
    pendingUpdatesRef.current = { ...pendingUpdatesRef.current, ...updates };

    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    debounceTimeoutRef.current = setTimeout(async () => {
      const updatesToSend = pendingUpdatesRef.current;
      pendingUpdatesRef.current = {};
      debounceTimeoutRef.current = null;

      try {
        const { error } = await supabase
          .from('site_settings')
          .update(updatesToSend)
          .eq('id', 'default');
        if (error) {
          console.error('Error writing settings to database:', error);
        }
      } catch (err) {
        console.error('Exception writing settings to database:', err);
      }
    }, 500);
  };

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(theme);
    safeSetStorageItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    // 1. Fetch initial settings from Supabase
    const fetchSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('site_settings')
          .select('*')
          .eq('id', 'default')
          .single();
        if (data && !error) {
          setHeroBackgroundState(data.hero_background as HeroBackgroundType);
          setMeteorDensityState(Number(data.meteor_density));
          setMeteorSpeedState(Number(data.meteor_speed));
          setGalaxyStarSpeedState(Number(data.galaxy_star_speed));
          setGalaxyDensityState(Number(data.galaxy_density));
          setGalaxyGlowIntensityState(Number(data.galaxy_glow_intensity));
          setGalaxySaturationState(Number(data.galaxy_saturation));
        }
      } catch (err) {
        console.warn('Could not fetch site settings from database, using local storage fallbacks:', err);
      }
    };

    fetchSettings();

    // 2. Subscribe to real-time changes after initial load completes
    let channel: any = null;
    const realtimeTimer = setTimeout(() => {
      channel = supabase
        .channel('site_settings_realtime')
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'site_settings',
            filter: 'id=eq.default'
          },
          (payload) => {
            const newSettings = payload.new;
            if (newSettings) {
              if (newSettings.hero_background !== undefined) setHeroBackgroundState(newSettings.hero_background);
              if (newSettings.meteor_density !== undefined) setMeteorDensityState(Number(newSettings.meteor_density));
              if (newSettings.meteor_speed !== undefined) setMeteorSpeedState(Number(newSettings.meteor_speed));
              if (newSettings.galaxy_star_speed !== undefined) setGalaxyStarSpeedState(Number(newSettings.galaxy_star_speed));
              if (newSettings.galaxy_density !== undefined) setGalaxyDensityState(Number(newSettings.galaxy_density));
              if (newSettings.galaxy_glow_intensity !== undefined) setGalaxyGlowIntensityState(Number(newSettings.galaxy_glow_intensity));
              if (newSettings.galaxy_saturation !== undefined) setGalaxySaturationState(Number(newSettings.galaxy_saturation));
            }
          }
        )
        .subscribe();
    }, 1200);

    return () => {
      clearTimeout(realtimeTimer);
      if (channel) {
        supabase.removeChannel(channel);
      }
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, []);

  const setHeroBackground = (bg: HeroBackgroundType) => {
    setHeroBackgroundState(bg);
    safeSetStorageItem('heroBackground', bg);
    queueDbUpdate({ hero_background: bg });
  };

  const setMeteorDensity = (val: number) => {
    setMeteorDensityState(val);
    safeSetStorageItem('meteorDensity', val.toString());
    queueDbUpdate({ meteor_density: val });
  };

  const setMeteorSpeed = (val: number) => {
    setMeteorSpeedState(val);
    safeSetStorageItem('meteorSpeed', val.toString());
    queueDbUpdate({ meteor_speed: val });
  };

  const setGalaxyStarSpeed = (val: number) => {
    setGalaxyStarSpeedState(val);
    safeSetStorageItem('galaxyStarSpeed', val.toString());
    queueDbUpdate({ galaxy_star_speed: val });
  };

  const setGalaxyDensity = (val: number) => {
    setGalaxyDensityState(val);
    safeSetStorageItem('galaxyDensity', val.toString());
    queueDbUpdate({ galaxy_density: val });
  };

  const setGalaxyGlowIntensity = (val: number) => {
    setGalaxyGlowIntensityState(val);
    safeSetStorageItem('galaxyGlowIntensity', val.toString());
    queueDbUpdate({ galaxy_glow_intensity: val });
  };

  const setGalaxySaturation = (val: number) => {
    setGalaxySaturationState(val);
    safeSetStorageItem('galaxySaturation', val.toString());
    queueDbUpdate({ galaxy_saturation: val });
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  return (
    <ThemeContext.Provider value={{ 
      theme, 
      toggleTheme, 
      heroBackground, 
      setHeroBackground,
      meteorDensity,
      setMeteorDensity,
      meteorSpeed,
      setMeteorSpeed,
      galaxyStarSpeed,
      setGalaxyStarSpeed,
      galaxyDensity,
      setGalaxyDensity,
      galaxyGlowIntensity,
      setGalaxyGlowIntensity,
      galaxySaturation,
      setGalaxySaturation
    }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
