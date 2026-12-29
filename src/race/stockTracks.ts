export const stockTracks = {
  'auto-club-oval': 'Auto Club Speedway',
  'bristol-oval': 'Bristol Motor Speedway',
  'charlotte-oval': 'Charlotte Motor Speedway',
  'chicagoland-oval': 'Chicagoland Speedway',
  'daytona-oval': 'Daytona International Speedway (oval)',
  'dover-oval': 'Dover Motor Speedway',
  'homestead-oval': 'Homestead-Miami Speedway',
  'indianapolis-oval': 'Indianapolis Motor Speedway (oval)',
  'kansas-oval': 'Kansas Speedway',
  'las-vegas-oval': 'Las Vegas Motor Speedway',
  'michigan-oval': 'Michigan International Speedway',
  'milwaukee-oval': 'The Milwaukee Mile',
  'pocono-oval': 'Pocono Raceway',
  'talladega-oval': 'Talladega Superspeedway',
  'watkins-glen-short': 'Watkins Glen (short)'
} as const;
export type StockTrack = keyof typeof stockTracks;
