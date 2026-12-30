import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  Laptop, 
  Smartphone, 
  Tablet,
  Headphones,
  Watch,
  Speaker,
  Mouse,
  PlusCircle, 
  ShieldCheck, 
  Lock, 
  CheckCircle2, 
  Copy, 
  ArrowRight, 
  Truck, 
  AlertCircle,
  HelpCircle,
  Upload,
  Camera,
  Info,
  Layers,
  FileCheck2
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { api } from '../lib/api';

function checkLuhn(raw) {
  const clean = String(raw || '').replace(/\D/g, '');
  if (!clean) return { isValid: null, message: '' };
  if (clean.length !== 14 && clean.length !== 15) {
    return { isValid: false, message: `Must be 14 or 15 digits (currently ${clean.length})` };
  }
  if (/^0{14,15}$/.test(clean) || /^1{14,15}$/.test(clean)) {
    return { isValid: false, message: 'Invalid repeating test characters' };
  }
  if (clean.length === 15) {
    let sum = 0;
    for (let i = 0; i < 15; i++) {
      let digit = parseInt(clean.charAt(i), 10);
      if (i % 2 === 1) {
        digit *= 2;
        if (digit > 9) digit -= 9;
      }
      sum += digit;
    }
    if (sum % 10 !== 0) {
      return { isValid: false, message: 'Failed Luhn Mod-10 checksum validation.' };
    }
  }
  return { isValid: true, message: 'Luhn Mod-10 Checksum Valid' };
}

export function RegisterEWastePage() {
  const navigate = useNavigate();

  // Primary Category Selection
  const [deviceCategory, setDeviceCategory] = useState('smartphone'); // 'smartphone', 'laptop', 'tablet', 'secondary'

  // General Fields
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [purchaseYear, setPurchaseYear] = useState('');
  const [color, setColor] = useState('');
  const [condition, setCondition] = useState('working');
  const [approximateWeightGrams, setApproximateWeightGrams] = useState('');
  const [description, setDescription] = useState('');

  // Identity
  const [serialNumber, setSerialNumber] = useState('');
  const [imei1, setImei1] = useState('');
  const [imei2, setImei2] = useState('');
  const [manufacturerId, setManufacturerId] = useState('');

  // Dynamic Specs - Smartphone & Tablet
  const [phoneProcessor, setPhoneProcessor] = useState('');
  const [phoneRam, setPhoneRam] = useState('');
  const [phoneStorage, setPhoneStorage] = useState('');
  const [phoneDisplay, setPhoneDisplay] = useState('');
  const [phoneBatteryCapacity, setPhoneBatteryCapacity] = useState('');
  const [phoneCamera, setPhoneCamera] = useState('');
  const [phoneOs, setPhoneOs] = useState('');
  const [phoneOsVersion, setPhoneOsVersion] = useState('');
  const [phoneSecurityPatch, setPhoneSecurityPatch] = useState('');
  const [phoneEncryptionStatus, setPhoneEncryptionStatus] = useState('encrypted');

  // Dynamic Specs - Laptop
  const [laptopCpu, setLaptopCpu] = useState('');
  const [laptopCpuGen, setLaptopCpuGen] = useState('');
  const [laptopRam, setLaptopRam] = useState('');
  const [laptopStorage, setLaptopStorage] = useState('');
  const [laptopGpu, setLaptopGpu] = useState('');
  const [laptopDisplay, setLaptopDisplay] = useState('');
  const [laptopBatteryHealth, setLaptopBatteryHealth] = useState('');
  const [laptopOs, setLaptopOs] = useState('');
  const [laptopOsVersion, setLaptopOsVersion] = useState('');
  const [laptopBios, setLaptopBios] = useState('');

  // Secondary Device Type
  const [secondaryType, setSecondaryType] = useState('wireless_earbuds');

  // Photographs (Real client-side file upload & preview state)
  const [photoFront, setPhotoFront] = useState(null); // { name, size, dataUrl }
  const [photoBack, setPhotoBack] = useState(null); // { name, size, dataUrl }

  const handleFileSelect = (e, target) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const fileData = {
        name: file.name,
        size: (file.size / 1024).toFixed(1) + ' KB',
        dataUrl: event.target.result,
      };
      if (target === 'front') setPhotoFront(fileData);
      else setPhotoBack(fileData);
    };
    reader.readAsDataURL(file);
  };

  // UI State
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [registeredSuccess, setRegisteredSuccess] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const imei1Validation = checkLuhn(imei1);
  const imei2Validation = checkLuhn(imei2);

  const validate = () => {
    const errors = {};
    if (!brand.trim()) errors.brand = 'Brand is required.';
    if (!model.trim()) errors.model = 'Model is required.';

    if (deviceCategory === 'smartphone' && imei1) {
      const v = checkLuhn(imei1);
      if (v.isValid === false) errors.imei1 = v.message;
    }
    if (deviceCategory === 'smartphone' && imei2) {
      const v = checkLuhn(imei2);
      if (v.isValid === false) errors.imei2 = v.message;
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) {
      setFormError('Please resolve the errors highlighted below.');
      return;
    }

    setIsSubmitting(true);
    setFormError(null);

    // Map device type for backend enum
    let backendDeviceType = 'mobile_phone';
    if (deviceCategory === 'laptop') backendDeviceType = 'laptop';
    else if (deviceCategory === 'tablet') backendDeviceType = 'tablet';
    else if (deviceCategory === 'secondary') backendDeviceType = 'other';

    // Collect dynamic specifications
    const specifications = {
      specType: deviceCategory,
      declaredAt: new Date().toISOString(),
      isCustomerDeclared: true,
      hardware: deviceCategory === 'laptop' ? {
        cpu: laptopCpu,
        cpuGen: laptopCpuGen,
        ram: laptopRam,
        storage: laptopStorage,
        gpu: laptopGpu,
        display: laptopDisplay,
        batteryHealth: laptopBatteryHealth,
      } : {
        processor: phoneProcessor,
        ram: phoneRam,
        storage: phoneStorage,
        display: phoneDisplay,
        batteryRatedCapacity: phoneBatteryCapacity,
        camera: phoneCamera,
      },
      software: deviceCategory === 'laptop' ? {
        os: laptopOs,
        osVersion: laptopOsVersion,
        bios: laptopBios,
      } : {
        os: phoneOs,
        osVersion: phoneOsVersion,
        securityPatch: phoneSecurityPatch,
        encryptionStatus: phoneEncryptionStatus,
      },
      identity: {
        serialNumber,
        imei1: cleanImei(imei1),
        imei2: cleanImei(imei2),
        manufacturerId,
      },
      conditionDetails: {
        declaredCondition: condition,
        purchaseYear,
        color,
      }
    };

    const payload = {
      deviceType: backendDeviceType,
      brand: brand.trim(),
      model: model.trim(),
      condition,
      approximateWeightGrams: approximateWeightGrams ? parseInt(approximateWeightGrams, 10) : (deviceCategory === 'laptop' ? 1800 : 190),
      description: description.trim() || `Customer registered ${brand} ${model}`,
      serialNumber: serialNumber.trim() || null,
      imei1: cleanImei(imei1),
      imei2: cleanImei(imei2),
      specifications,
      photos: [
        photoFront ? { label: 'Front Photo', fileName: photoFront.name } : null,
        photoBack ? { label: 'Back Photo', fileName: photoBack.name } : null,
      ].filter(Boolean),
    };

    try {
      const res = await api.post('/ewaste', payload);
      if (res.data?.success) {
        setRegisteredSuccess(res.data.item);
      } else {
        throw new Error(res.data?.message || 'Registration failed');
      }
    } catch (err) {
      console.error('Registration error:', err);
      setFormError(err.response?.data?.message || err.message || 'Failed to register device.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const cleanImei = (val) => {
    if (!val) return null;
    const digits = String(val).replace(/\D/g, '');
    return digits.length > 0 ? digits : null;
  };

  const copyToClipboard = (text) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  if (registeredSuccess) {
    return (
      <DashboardLayout currentRole="customer" title="Device Registration Confirmed">
        <div className="max-w-2xl mx-auto space-y-6 py-6">
          <Card className="bg-white border-[#9ED0D5] shadow-xs">
            <CardContent className="p-8 text-center space-y-5">
              <div className="h-14 w-14 rounded-full bg-[#E4F1F2] text-[#087F8C] border border-[#9ED0D5] flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-8 w-8" />
              </div>

              <div>
                <Badge variant="emerald" className="text-xs mb-2">
                  CUSTOMER DECLARED • PENDING RECYCLER VERIFICATION
                </Badge>
                <h2 className="text-xl font-bold text-[#172033]">
                  Device Registered Successfully
                </h2>
                <p className="text-xs text-[#64748B] mt-1">
                  Cryptographic identity fingerprint generated and anchored to blockchain audit trail.
                </p>
              </div>

              {/* Unique E-Waste ID Box */}
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 max-w-md mx-auto text-center space-y-1">
                <span className="text-[10px] text-[#64748B] uppercase font-bold tracking-wider">
                  Unique E-Waste Tracking ID
                </span>
                <div className="font-mono text-lg font-extrabold text-[#087F8C] flex items-center justify-center gap-2">
                  <span>{registeredSuccess.wasteCode}</span>
                  <Button
                    onClick={() => copyToClipboard(registeredSuccess.wasteCode)}
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-slate-500 hover:text-slate-900"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                  </Button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                <Button
                  onClick={() => navigate(`/dashboard/customer/items/${registeredSuccess.id}`)}
                  variant="default"
                  className="gap-2 font-semibold w-full sm:w-auto"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>View Custody & QR Passport</span>
                </Button>
                <Button
                  onClick={() => navigate(`/dashboard/customer/items/${registeredSuccess.id}/pickup`)}
                  variant="outline"
                  className="gap-2 border-slate-300 text-slate-700 hover:bg-slate-50 w-full sm:w-auto"
                >
                  <Truck className="h-4 w-4 text-[#087F8C]" />
                  <span>Request Doorstep Pickup</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout
      currentRole="customer"
      title="Register Electronic Asset"
      subtitle="Enter hardware specifications to issue a tamper-evident digital product passport with cryptographic on-chain anchoring."
    >
      <div className="max-w-4xl mx-auto space-y-6">
        
        {/* Category Selector Tabs */}
        <div className="bg-white p-2 rounded-xl border border-slate-200 shadow-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => setDeviceCategory('smartphone')}
              className={`p-3 rounded-lg border text-left flex items-center gap-2.5 transition-all ${
                deviceCategory === 'smartphone'
                  ? 'border-[#087F8C] bg-[#E4F1F2] text-[#087F8C] font-bold shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-[#F8FAFC]'
              }`}
            >
              <Smartphone className="h-5 w-5 shrink-0" />
              <div>
                <div className="text-xs font-semibold">Smartphone</div>
                <div className="text-[10px] text-[#64748B]">IMEI &amp; Mobile SoC</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDeviceCategory('laptop')}
              className={`p-3 rounded-lg border text-left flex items-center gap-2.5 transition-all ${
                deviceCategory === 'laptop'
                  ? 'border-[#087F8C] bg-[#E4F1F2] text-[#087F8C] font-bold shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-[#F8FAFC]'
              }`}
            >
              <Laptop className="h-5 w-5 shrink-0" />
              <div>
                <div className="text-xs font-semibold">Laptop</div>
                <div className="text-[10px] text-[#64748B]">CPU, RAM &amp; Storage</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDeviceCategory('tablet')}
              className={`p-3 rounded-lg border text-left flex items-center gap-2.5 transition-all ${
                deviceCategory === 'tablet'
                  ? 'border-[#087F8C] bg-[#E4F1F2] text-[#087F8C] font-bold shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-[#F8FAFC]'
              }`}
            >
              <Tablet className="h-5 w-5 shrink-0" />
              <div>
                <div className="text-xs font-semibold">Tablet</div>
                <div className="text-[10px] text-[#64748B]">Display &amp; Battery</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setDeviceCategory('secondary')}
              className={`p-3 rounded-lg border text-left flex items-center gap-2.5 transition-all ${
                deviceCategory === 'secondary'
                  ? 'border-[#087F8C] bg-[#E4F1F2] text-[#087F8C] font-bold shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-[#F8FAFC]'
              }`}
            >
              <Headphones className="h-5 w-5 shrink-0" />
              <div>
                <div className="text-xs font-semibold">Small Electronics</div>
                <div className="text-[10px] text-[#64748B]">Wearables &amp; Audio</div>
              </div>
            </button>
          </div>
        </div>

        {/* Informational Badge Notice */}
        <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-[#64748B] flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="border-amber-300 text-amber-800 bg-amber-50 text-[10px]">
              CUSTOMER DECLARED
            </Badge>
            <span>All entered specifications remain customer-declared until physical inspection by certified recyclers.</span>
          </div>
          <div className="text-[11px] font-mono text-[#087F8C] hidden sm:block font-semibold">
            Zero-PII Storage Model
          </div>
        </div>

        {formError && (
          <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{formError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          
          {/* Section 1: Basic Identity & Hardware */}
          <Card className="bg-white border-slate-200 shadow-xs">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-bold text-[#172033] flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-[#087F8C]" />
                <span>Basic Equipment Information</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-xs">
              
              {deviceCategory === 'secondary' && (
                <div className="space-y-1">
                  <Label htmlFor="secondaryType" className="text-xs font-semibold text-[#172033]">
                    Device Sub-Category *
                  </Label>
                  <select
                    id="secondaryType"
                    value={secondaryType}
                    onChange={(e) => setSecondaryType(e.target.value)}
                    className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#087F8C]"
                  >
                    <option value="wireless_earbuds">Wireless Earbuds / TWS</option>
                    <option value="smartwatch">Smartwatch / Fitness Band</option>
                    <option value="bluetooth_speaker">Bluetooth Speaker</option>
                    <option value="keyboard_mouse">Computer Mouse / Keyboard</option>
                    <option value="power_bank">Power Bank</option>
                    <option value="other_small">Other Small Electronic Accessory</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label htmlFor="brand" className="text-xs font-semibold text-[#172033]">
                    Manufacturer / Brand *
                  </Label>
                  <Input
                    id="brand"
                    placeholder="e.g. Apple, Samsung, Lenovo, Dell"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="bg-[#F8FAFC]"
                  />
                  {fieldErrors.brand && <p className="text-[11px] text-rose-600">{fieldErrors.brand}</p>}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="model" className="text-xs font-semibold text-[#172033]">
                    Model Identifier *
                  </Label>
                  <Input
                    id="model"
                    placeholder="e.g. Galaxy S20 FE, ThinkPad X1 Carbon"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="bg-[#F8FAFC]"
                  />
                  {fieldErrors.model && <p className="text-[11px] text-rose-600">{fieldErrors.model}</p>}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="purchaseYear" className="text-xs font-semibold text-[#172033]">
                    Purchase Year
                  </Label>
                  <Input
                    id="purchaseYear"
                    placeholder="e.g. 2021"
                    type="number"
                    min="2000"
                    max="2026"
                    value={purchaseYear}
                    onChange={(e) => setPurchaseYear(e.target.value)}
                    className="bg-[#F8FAFC]"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="color" className="text-xs font-semibold text-[#172033]">
                    Color Finish
                  </Label>
                  <Input
                    id="color"
                    placeholder="e.g. Space Grey, Cloud Navy"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="bg-[#F8FAFC]"
                  />
                </div>
              </div>

              {/* Physical Condition Selector */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <Label className="text-xs font-semibold text-[#172033]">
                  Physical &amp; Operational Condition *
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { val: 'working', label: 'Working', desc: 'Powers on, functional display & battery' },
                    { val: 'damaged', label: 'Damaged', desc: 'Cracked screen or cosmetic casing cracks' },
                    { val: 'not_working', label: 'Non-Functional', desc: 'Does not power on, board failure' }
                  ].map((c) => (
                    <button
                      key={c.val}
                      type="button"
                      onClick={() => setCondition(c.val)}
                      className={`p-3 rounded-lg border text-left transition-all ${
                        condition === c.val
                          ? 'border-[#087F8C] bg-[#E4F1F2] text-[#087F8C] font-semibold'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="text-xs font-bold">{c.label}</div>
                      <div className="text-[10px] text-[#64748B] mt-0.5">{c.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Serial Number & Identity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="serialNumber" className="text-xs font-semibold text-[#172033]">
                      Serial Number
                    </Label>
                    <Badge variant="outline" className="text-[9px] gap-1 text-[#64748B]">
                      <Lock className="h-2 w-2" />
                      <span>Encrypted</span>
                    </Badge>
                  </div>
                  <Input
                    id="serialNumber"
                    placeholder="e.g. SN-8921-X992"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    className="font-mono text-xs bg-[#F8FAFC]"
                  />
                </div>

                <div className="space-y-1">
                  <Label htmlFor="approximateWeightGrams" className="text-xs font-semibold text-[#172033]">
                    Calibrated Weight (grams)
                  </Label>
                  <Input
                    id="approximateWeightGrams"
                    type="number"
                    placeholder={deviceCategory === 'laptop' ? 'e.g. 1400' : 'e.g. 190'}
                    value={approximateWeightGrams}
                    onChange={(e) => setApproximateWeightGrams(e.target.value)}
                    className="bg-[#F8FAFC]"
                  />
                </div>
              </div>

              {/* Smartphone / Tablet IMEI Section */}
              {(deviceCategory === 'smartphone' || deviceCategory === 'tablet') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="imei1" className="text-xs font-semibold text-[#172033]">
                        Primary IMEI 1 (14/15 digits)
                      </Label>
                      {imei1Validation.isValid !== null && (
                        <span className={`text-[10px] font-mono ${imei1Validation.isValid ? 'text-[#087F8C]' : 'text-rose-600'}`}>
                          {imei1Validation.message}
                        </span>
                      )}
                    </div>
                    <Input
                      id="imei1"
                      placeholder="e.g. 356938031234492"
                      value={imei1}
                      onChange={(e) => setImei1(e.target.value)}
                      className="font-mono text-xs bg-[#F8FAFC]"
                      maxLength={18}
                    />
                    {fieldErrors.imei1 && <p className="text-[11px] text-rose-600">{fieldErrors.imei1}</p>}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="imei2" className="text-xs font-semibold text-[#172033]">
                        Secondary IMEI 2 (Dual SIM / eSIM)
                      </Label>
                      {imei2Validation.isValid !== null && (
                        <span className={`text-[10px] font-mono ${imei2Validation.isValid ? 'text-[#087F8C]' : 'text-rose-600'}`}>
                          {imei2Validation.message}
                        </span>
                      )}
                    </div>
                    <Input
                      id="imei2"
                      placeholder="Optional"
                      value={imei2}
                      onChange={(e) => setImei2(e.target.value)}
                      className="font-mono text-xs bg-[#F8FAFC]"
                      maxLength={18}
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Section 2: Dynamic Category-Specific Hardware & Software Specifications */}
          {deviceCategory === 'smartphone' && (
            <Card className="bg-white border-slate-200 shadow-xs">
              <CardHeader className="pb-3 border-b border-slate-100">
                <CardTitle className="text-sm font-bold text-[#172033] flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Smartphone className="h-4 w-4 text-[#087F8C]" />
                    <span>Smartphone Hardware &amp; Software Specifications</span>
                  </span>
                  <Badge variant="outline" className="text-[10px] text-[#087F8C] border-[#9ED0D5] bg-[#E4F1F2]">
                    Declared
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Processor (SoC)</Label>
                    <Input
                      placeholder="e.g. Snapdragon 865, A14 Bionic"
                      value={phoneProcessor}
                      onChange={(e) => setPhoneProcessor(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">RAM</Label>
                    <Input
                      placeholder="e.g. 6GB, 8GB, 12GB"
                      value={phoneRam}
                      onChange={(e) => setPhoneRam(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Internal Storage</Label>
                    <Input
                      placeholder="e.g. 128GB, 256GB"
                      value={phoneStorage}
                      onChange={(e) => setPhoneStorage(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Display</Label>
                    <Input
                      placeholder='e.g. 6.5" Super AMOLED 120Hz'
                      value={phoneDisplay}
                      onChange={(e) => setPhoneDisplay(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Battery Rated Capacity</Label>
                    <Input
                      placeholder="e.g. 4500 mAh"
                      value={phoneBatteryCapacity}
                      onChange={(e) => setPhoneBatteryCapacity(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Camera Array</Label>
                    <Input
                      placeholder="e.g. 12MP Wide + 12MP Ultra-Wide"
                      value={phoneCamera}
                      onChange={(e) => setPhoneCamera(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Operating System</Label>
                    <Input
                      placeholder="e.g. Android 13, iOS 17"
                      value={phoneOs}
                      onChange={(e) => setPhoneOs(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Security Patch Level</Label>
                    <Input
                      placeholder="e.g. May 2024"
                      value={phoneSecurityPatch}
                      onChange={(e) => setPhoneSecurityPatch(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Hardware Encryption</Label>
                    <select
                      value={phoneEncryptionStatus}
                      onChange={(e) => setPhoneEncryptionStatus(e.target.value)}
                      className="w-full h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#087F8C]"
                    >
                      <option value="encrypted">Encrypted (File-Based / FBE)</option>
                      <option value="unencrypted">Unencrypted</option>
                      <option value="unknown">Unknown</option>
                    </select>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {deviceCategory === 'laptop' && (
            <Card className="bg-white border-slate-200 shadow-xs">
              <CardHeader className="pb-3 border-b border-slate-100">
                <CardTitle className="text-sm font-bold text-[#172033] flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Laptop className="h-4 w-4 text-blue-600" />
                    <span>Laptop Hardware &amp; Firmware Specifications</span>
                  </span>
                  <Badge variant="outline" className="text-[10px] text-blue-700 border-blue-200 bg-blue-50">
                    Declared
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">CPU Model</Label>
                    <Input
                      placeholder="e.g. Intel Core i7-1185G7, AMD Ryzen 7"
                      value={laptopCpu}
                      onChange={(e) => setLaptopCpu(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">RAM Capacity &amp; Type</Label>
                    <Input
                      placeholder="e.g. 16GB LPDDR4X"
                      value={laptopRam}
                      onChange={(e) => setLaptopRam(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Storage Type &amp; Size</Label>
                    <Input
                      placeholder="e.g. 512GB NVMe PCIe M.2 SSD"
                      value={laptopStorage}
                      onChange={(e) => setLaptopStorage(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">GPU Graphics</Label>
                    <Input
                      placeholder="e.g. Intel Iris Xe / NVIDIA RTX 3050"
                      value={laptopGpu}
                      onChange={(e) => setLaptopGpu(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Display Size &amp; Resolution</Label>
                    <Input
                      placeholder='e.g. 14" 1920x1080 IPS'
                      value={laptopDisplay}
                      onChange={(e) => setLaptopDisplay(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Battery Health</Label>
                    <Input
                      placeholder="e.g. 85% capacity, Cycle count: 210"
                      value={laptopBatteryHealth}
                      onChange={(e) => setLaptopBatteryHealth(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">Operating System</Label>
                    <Input
                      placeholder="e.g. Windows 11 Pro, Ubuntu 22.04"
                      value={laptopOs}
                      onChange={(e) => setLaptopOs(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">OS Build Version</Label>
                    <Input
                      placeholder="e.g. 23H2 (Build 22631)"
                      value={laptopOsVersion}
                      onChange={(e) => setLaptopOsVersion(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-[#172033]">BIOS / UEFI Firmware</Label>
                    <Input
                      placeholder="e.g. N2WET30W (1.16)"
                      value={laptopBios}
                      onChange={(e) => setLaptopBios(e.target.value)}
                      className="bg-[#F8FAFC]"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Section 3: Physical Condition & Photographs */}
          <Card className="bg-white border-slate-200 shadow-xs">
            <CardHeader className="pb-3 border-b border-slate-100">
              <CardTitle className="text-sm font-bold text-[#172033] flex items-center gap-2">
                <Camera className="h-4 w-4 text-[#087F8C]" />
                <span>Physical Custody Photographs &amp; Donor Notes</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-5 space-y-4 text-xs">
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Front Photo Upload */}
                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] text-center space-y-2.5 transition-colors hover:border-[#087F8C]">
                  {photoFront ? (
                    <div className="space-y-2">
                      <img
                        src={photoFront.dataUrl}
                        alt="Front View Preview"
                        className="h-24 w-24 object-cover rounded-lg mx-auto border border-slate-200 shadow-2xs"
                      />
                      <div className="text-xs font-semibold text-[#172033] truncate max-w-[200px] mx-auto">
                        {photoFront.name}
                      </div>
                      <div className="text-[10px] text-[#087F8C] font-mono font-medium">
                        {photoFront.size} • Attached
                      </div>
                      <Button
                        type="button"
                        onClick={() => setPhotoFront(null)}
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs border-rose-200 text-rose-700 hover:bg-rose-50"
                      >
                        Remove Photo
                      </Button>
                    </div>
                  ) : (
                    <>
                      <Camera className="h-6 w-6 text-slate-400 mx-auto" />
                      <div className="text-xs font-semibold text-[#172033]">Front View Photograph</div>
                      <div className="text-[10px] text-[#64748B]">Showing screen condition and bezel integrity (Optional)</div>
                      <label
                        htmlFor="frontPhotoUpload"
                        className="inline-flex items-center justify-center h-7 px-3 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer shadow-2xs transition-colors"
                      >
                        Choose Photo
                      </label>
                      <input
                        type="file"
                        id="frontPhotoUpload"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleFileSelect(e, 'front')}
                      />
                    </>
                  )}
                </div>

                {/* Back Photo Upload */}
                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] text-center space-y-2.5 transition-colors hover:border-[#087F8C]">
                  {photoBack ? (
                    <div className="space-y-2">
                      <img
                        src={photoBack.dataUrl}
                        alt="Back View Preview"
                        className="h-24 w-24 object-cover rounded-lg mx-auto border border-slate-200 shadow-2xs"
                      />
                      <div className="text-xs font-semibold text-[#172033] truncate max-w-[200px] mx-auto">
                        {photoBack.name}
                      </div>
                      <div className="text-[10px] text-[#087F8C] font-mono font-medium">
                        {photoBack.size} • Attached
                      </div>
                      <Button
                        type="button"
                        onClick={() => setPhotoBack(null)}
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs border-rose-200 text-rose-700 hover:bg-rose-50"
                      >
                        Remove Photo
                      </Button>
                    </div>
                  ) : (
                    <>
                      <Camera className="h-6 w-6 text-slate-400 mx-auto" />
                      <div className="text-xs font-semibold text-[#172033]">Back View / Label Photograph</div>
                      <div className="text-[10px] text-[#64748B]">Showing serial tag, manufacturer model label &amp; chassis (Optional)</div>
                      <label
                        htmlFor="backPhotoUpload"
                        className="inline-flex items-center justify-center h-7 px-3 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer shadow-2xs transition-colors"
                      >
                        Choose Photo
                      </label>
                      <input
                        type="file"
                        id="backPhotoUpload"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => handleFileSelect(e, 'back')}
                      />
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-1 pt-2 border-t border-slate-100">
                <Label htmlFor="description" className="text-xs font-semibold text-[#172033]">
                  Additional Donor Notes / Handover Instructions
                </Label>
                <textarea
                  id="description"
                  rows={3}
                  placeholder="Notes about accessories included (e.g. charger, cable), known battery issues, or data erasure declaration..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-[#F8FAFC] p-2.5 text-xs text-[#172033] focus:outline-none focus:ring-2 focus:ring-[#087F8C]"
                />
              </div>

            </CardContent>
          </Card>

          {/* Submit Action */}
          <div className="flex items-center justify-between pt-2">
            <Link to="/devices">
              <Button type="button" variant="ghost" size="sm" className="text-slate-600">
                Cancel
              </Button>
            </Link>
            <Button
              type="submit"
              disabled={isSubmitting}
              variant="default"
              size="lg"
              className="gap-2 font-semibold shadow-xs"
            >
              {isSubmitting ? (
                <span>Generating Cryptographic Passport...</span>
              ) : (
                <>
                  <PlusCircle className="h-4 w-4" />
                  <span>Register Asset &amp; Anchor on Blockchain</span>
                </>
              )}
            </Button>
          </div>

        </form>
      </div>
    </DashboardLayout>
  );
}
