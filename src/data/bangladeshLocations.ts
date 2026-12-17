export const BANGLADESH_DISTRICTS: string[] = [
  'Bagerhat', 'Bandarban', 'Barguna', 'Barishal', 'Bhola', 'Bogura', 'Brahmanbaria',
  'Chandpur', 'Chapainawabganj', 'Chattogram', 'Chuadanga', "Cox's Bazar", 'Cumilla',
  'Dhaka', 'Dinajpur', 'Faridpur', 'Feni', 'Gaibandha', 'Gazipur', 'Gopalganj',
  'Habiganj', 'Jamalpur', 'Jashore', 'Jhalokati', 'Jhenaidah', 'Joypurhat',
  'Khagrachhari', 'Khulna', 'Kishoreganj', 'Kurigram', 'Kushtia', 'Lakshmipur',
  'Lalmonirhat', 'Madaripur', 'Magura', 'Manikganj', 'Meherpur', 'Moulvibazar',
  'Munshiganj', 'Mymensingh', 'Naogaon', 'Narail', 'Narayanganj', 'Narsingdi',
  'Natore', 'Netrokona', 'Nilphamari', 'Noakhali', 'Pabna', 'Panchagarh',
  'Patuakhali', 'Pirojpur', 'Rajbari', 'Rajshahi', 'Rangamati', 'Rangpur',
  'Satkhira', 'Shariatpur', 'Sherpur', 'Sirajganj', 'Sunamganj', 'Sylhet',
  'Tangail', 'Thakurgaon',
];

export const UPAZILAS_BY_DISTRICT: Record<string, string[]> = {
  Chuadanga: ['Chuadanga Sadar', 'Alamdanga', 'Damurhuda', 'Jibannagar'],
  Dhaka: ['Dhanmondi', 'Gulshan', 'Mirpur', 'Uttara', 'Mohammadpur', 'Motijheel', 'Badda', 'Savar', 'Keraniganj', 'Dhamrai', 'Nawabganj', 'Dohar'],
  Chattogram: ['Kotwali', 'Panchlaish', 'Halishahar', 'Agrabad', 'Pahartali', 'Hathazari', 'Patiya', 'Sitakunda'],
  Khulna: ['Khulna Sadar', 'Sonadanga', 'Khalishpur', 'Daulatpur', 'Dumuria', 'Batiaghata'],
  Rajshahi: ['Boalia', 'Motihar', 'Rajpara', 'Shah Makhdum', 'Paba', 'Godagari', 'Bagha'],
  Sylhet: ['Sylhet Sadar', 'Beanibazar', 'Golapganj', 'Companiganj', 'Jaintiapur'],
  Jhenaidah: ['Jhenaidah Sadar', 'Kaliganj', 'Kotchandpur', 'Maheshpur', 'Shailkupa', 'Harinakunda'],
  Kushtia: ['Kushtia Sadar', 'Kumarkhali', 'Khoksa', 'Mirpur', 'Bheramara', 'Daulatpur'],
  Gazipur: ['Gazipur Sadar', 'Tongi', 'Kaliakair', 'Kaliganj', 'Kapasia', 'Sreepur'],
  Narayanganj: ['Narayanganj Sadar', 'Bandar', 'Fatullah', 'Siddhirganj', 'Rupganj', 'Sonargaon'],
  Cumilla: ['Cumilla Adarsha Sadar', 'Daudkandi', 'Chandina', 'Laksam', 'Barura'],
  Jashore: ['Jashore Sadar', 'Abhaynagar', 'Bagherpara', 'Chaugachha', 'Jhikargachha', 'Sharsha'],
};

export const UNIONS_BY_UPAZILA: Record<string, string[]> = {
  'Chuadanga Sadar': ['Alukdia', 'Begumpur', 'Kutubpur', 'Mominpur', 'Padmabila', 'Shankarchandra', 'Titudaha', 'Chuadanga Pourashava'],
  Alamdanga: ['Alamdanga Pourashava', 'Bhangbaria', 'Chithla', 'Dauki', 'Gokhalkhali', 'Hardhi', 'Jehala', 'Kalidaspur', 'Khashkarara'],
  Damurhuda: ['Damurhuda', 'Darshana Pourashava', 'Howli', 'Juranpur', 'Karpasdanga', 'Kuralgachi', 'Natudah', 'Parkrishnapur'],
  Jibannagar: ['Jibannagar Pourashava', 'Andulbaria', 'Banka', 'Hasadah', 'Keddike', 'Monoharpur', 'Raypur', 'Uthali'],
};

export function resolveDeliveryZoneId(district: string): string {
  if (district === 'Chuadanga') return 'inside-chuadanga';
  if (district === 'Dhaka') return 'inside-dhaka';
  if (['Jhenaidah', 'Kushtia', 'Meherpur', 'Jashore'].includes(district)) {
    return 'outside-chuadanga';
  }
  return 'outside-dhaka';
}
