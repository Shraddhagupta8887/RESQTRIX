import { MapPin } from 'lucide-react';
import {
  INDIAN_STATES,
  getDistrictsForState,
  getCitiesForDistrict,
} from '../lib/indiaLocations.ts';
import type { SelectedLocation } from '../types/resqtrix.ts';

interface Props {
  value: SelectedLocation;
  onChange: (next: SelectedLocation) => void;
  compact?: boolean;
  labelPrefix?: string;
}

export default function LocationSelector({
  value,
  onChange,
  compact = false,
  labelPrefix = '',
}: Props) {
  const districts = getDistrictsForState(value.state);
  const cities = getCitiesForDistrict(value.state, value.district);

  const handleStateChange = (nextState: string) => {
    const nextDistricts = getDistrictsForState(nextState);
    const nextDistrict = nextDistricts[0] ?? '';
    const nextCities = getCitiesForDistrict(nextState, nextDistrict);
    const nextCity = nextCities[0] ?? '';
    onChange({ state: nextState, district: nextDistrict, city: nextCity });
  };

  const handleDistrictChange = (nextDistrict: string) => {
    const nextCities = getCitiesForDistrict(value.state, nextDistrict);
    const nextCity = nextCities[0] ?? '';
    onChange({ state: value.state, district: nextDistrict, city: nextCity });
  };

  const handleCityChange = (nextCity: string) => {
    onChange({ state: value.state, district: value.district, city: nextCity });
  };

  const selectClass = compact
    ? 'w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#292522] focus:border-[#8B6F5C] focus:outline-none'
    : 'w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522] focus:border-[#8B6F5C] focus:outline-none';

  const labelClass = compact
    ? 'mb-1 block text-[11px] text-[#77716C]'
    : 'mb-1 block text-xs text-[#77716C]';

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
      <div>
        <label className={labelClass}>
          {compact && <MapPin className="mr-1 inline h-3 w-3 text-[#8B6F5C]" />}
          {labelPrefix}State / UT
        </label>
        <select
          value={value.state}
          onChange={(e) => handleStateChange(e.target.value)}
          className={selectClass}
          required
          aria-label="Select State or Union Territory"
        >
          <option value="">Select State / UT</option>
          {INDIAN_STATES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className={labelClass}>{labelPrefix}District</label>
        <select
          value={value.district}
          onChange={(e) => handleDistrictChange(e.target.value)}
          className={selectClass}
          disabled={!value.state || districts.length === 0}
          required
          aria-label="Select District"
        >
          <option value="">Select District</option>
          {districts.map((dist) => (
            <option key={dist} value={dist}>
              {dist}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className={labelClass}>{labelPrefix}City / Town</label>
        <select
          value={value.city}
          onChange={(e) => handleCityChange(e.target.value)}
          className={selectClass}
          disabled={!value.district || cities.length === 0}
          required
          aria-label="Select City"
        >
          <option value="">Select City</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
