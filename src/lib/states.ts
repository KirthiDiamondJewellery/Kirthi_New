/**
 * The States and union territories, with their codes on GST papers and the digits their PIN codes begin with. The State
 * decides how the GST is split, and the buyer's choice counts: the digits only ask about what cannot be.
 */
export const STATES: { code: string; name: string; pins: RegExp }[] = [
  { code: '01', name: 'Jammu and Kashmir', pins: /^(?:1[89])/ },
  { code: '02', name: 'Himachal Pradesh', pins: /^(?:17)/ },
  { code: '03', name: 'Punjab', pins: /^(?:1[456])/ },
  { code: '04', name: 'Chandigarh', pins: /^(?:16|1440[3-9])/ },
  { code: '05', name: 'Uttarakhand', pins: /^(?:24[46-9]|254|26[23])/ },
  { code: '06', name: 'Haryana', pins: /^(?:1[23])/ },
  { code: '07', name: 'Delhi', pins: /^(?:11)/ },
  { code: '08', name: 'Rajasthan', pins: /^(?:3[0-4])/ },
  { code: '09', name: 'Uttar Pradesh', pins: /^(?:2[0-35-8]|24[0-7]|26[12])/ },
  { code: '10', name: 'Bihar', pins: /^(?:8[0-5])/ },
  { code: '11', name: 'Sikkim', pins: /^(?:737|750)/ },
  { code: '12', name: 'Arunachal Pradesh', pins: /^(?:79[0-2])/ },
  { code: '13', name: 'Nagaland', pins: /^(?:79[78])/ },
  { code: '14', name: 'Manipur', pins: /^(?:79[56])/ },
  { code: '15', name: 'Mizoram', pins: /^(?:796)/ },
  { code: '16', name: 'Tripura', pins: /^(?:799)/ },
  { code: '17', name: 'Meghalaya', pins: /^(?:79[34])/ },
  { code: '18', name: 'Assam', pins: /^(?:78)/ },
  { code: '19', name: 'West Bengal', pins: /^(?:7[0-4])/ },
  { code: '20', name: 'Jharkhand', pins: /^(?:81[4-9]|82|83[0-5])/ },
  { code: '21', name: 'Odisha', pins: /^(?:7[5-7])/ },
  { code: '22', name: 'Chhattisgarh', pins: /^(?:49)/ },
  { code: '23', name: 'Madhya Pradesh', pins: /^(?:4[5-8]|490)/ },
  { code: '24', name: 'Gujarat', pins: /^(?:3[6-9])/ },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu', pins: /^(?:396|362)/ },
  { code: '27', name: 'Maharashtra', pins: /^(?:4[0-4])/ },
  { code: '29', name: 'Karnataka', pins: /^(?:5[4-9]|53[7-9])/ },
  { code: '30', name: 'Goa', pins: /^(?:403)/ },
  { code: '31', name: 'Lakshadweep', pins: /^(?:682)/ },
  { code: '32', name: 'Kerala', pins: /^(?:6[7-9]|6010|607008|777)/ },
  { code: '33', name: 'Tamil Nadu', pins: /^(?:6[0-6]|536)/ },
  { code: '34', name: 'Puducherry', pins: /^(?:60[579]|673310)/ },
  { code: '35', name: 'Andaman and Nicobar Islands', pins: /^(?:744)/ },
  { code: '36', name: 'Telangana', pins: /^(?:50|53[14])/ },
  { code: '37', name: 'Andhra Pradesh', pins: /^(?:50[2-79]|5[1-3])/ },
  { code: '38', name: 'Ladakh', pins: /^(?:194)/ },
]
/** Kerala: CGST and SGST. Every other code: IGST. */
export const HOME_STATE = '32'
export const stateName = (code?: string | null) => STATES.find((s) => s.code === code)?.name ?? null
export const pinFits = (pin: string, stateCode: string) => Boolean(STATES.find((s) => s.code === stateCode)?.pins.test(pin.replace(/\s/g, '')))
