import {createContext,useContext} from 'react';
import type {WeatherData} from './model.ts';
import type {currentRain} from './currentRain.ts';

export const CalendarWeatherContext=createContext<{
  data:WeatherData|null;
  clock:number;
  rainNow:ReturnType<typeof currentRain>;
} | null>(null);
export const useCalendarWeather=()=>useContext(CalendarWeatherContext);
