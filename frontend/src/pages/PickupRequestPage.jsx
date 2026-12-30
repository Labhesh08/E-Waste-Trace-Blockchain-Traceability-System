import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { 
  Truck, 
  MapPin, 
  Calendar, 
  FileText, 
  ArrowLeft, 
  CheckCircle2, 
  AlertCircle, 
  Laptop, 
  Smartphone,
  ShieldCheck,
  RotateCw
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { Badge } from '../components/ui/Badge';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { api } from '../lib/api';

export function PickupRequestPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [item, setItem] = useState(null);
  const [loadError, setLoadError] = useState(null);

  // Form Fields
  const [pickupAddress, setPickupAddress] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [requestedPickupDate, setRequestedPickupDate] = useState('');
  const [notes, setNotes] = useState('');

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [pickupSuccess, setPickupSuccess] = useState(null);

  // Fetch item details to verify eligibility
  const fetchItem = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await api.get(`/ewaste/${id}`);
      if (res.data.success) {
        setItem(res.data.item);
        if (res.data.pickupRequest) {
          // Already has a pickup request
          setLoadError('An active pickup request already exists for this device.');
        } else if (res.data.item.currentStatus !== 'registered') {
          setLoadError(`This item is currently in the "${res.data.item.currentStatus}" stage and cannot accept new pickup requests.`);
        }
      }
    } catch (err) {
      console.error('Error fetching item for pickup:', err);
      setLoadError(err.response?.data?.message || 'Failed to load item for pickup.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItem();
  }, [id]);

  const validate = () => {
    const errors = {};
    if (!pickupAddress.trim() || pickupAddress.trim().length < 5) {
      errors.pickupAddress = 'Street address is required (minimum 5 characters).';
    } else if (pickupAddress.trim().length > 300) {
      errors.pickupAddress = 'Address cannot exceed 300 characters.';
    }

    if (city && city.trim().length > 100) {
      errors.city = 'City cannot exceed 100 characters.';
    }

    if (postalCode && postalCode.trim().length > 20) {
      errors.postalCode = 'Postal code cannot exceed 20 characters.';
    }

    if (notes && notes.trim().length > 500) {
      errors.notes = 'Instructions cannot exceed 500 characters.';
    }

    if (requestedPickupDate) {
      const selected = new Date(requestedPickupDate);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (selected < today) {
        errors.requestedPickupDate = 'Preferred pickup date cannot be in the past.';
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError(null);

    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const payload = {
        pickupAddress: pickupAddress.trim(),
        city: city.trim() || undefined,
        postalCode: postalCode.trim() || undefined,
        requestedPickupDate: requestedPickupDate || undefined,
        notes: notes.trim() || undefined,
      };

      const res = await api.post(`/ewaste/${id}/pickup-requests`, payload);
      if (res.data.success && res.data.pickupRequest) {
        setPickupSuccess(res.data.pickupRequest);
      }
    } catch (err) {
      console.error('Pickup request error:', err);
      setSubmitError(err.response?.data?.message || 'Failed to submit pickup request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Calculate minimum date for pickup (tomorrow or today)
  const todayString = new Date().toISOString().split('T')[0];

  return (
    <DashboardLayout
      currentRole="customer"
      title="Schedule Doorstep Pickup"
      subtitle="Arrange safe, certified doorstep collection of your registered electronic waste by authorized collection agents."
    >
      {loading ? (
        <div className="p-16 text-center text-slate-400 rounded-xl border border-slate-200 bg-white">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-[#087F8C] border-t-transparent mb-3" />
          <p className="text-sm">Verifying item pickup eligibility...</p>
        </div>
      ) : loadError ? (
        <Card className="border-amber-500/40 bg-amber-950/10 p-8 text-center space-y-4 max-w-lg mx-auto">
          <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400">
            <AlertCircle className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">Pickup Cannot Be Scheduled</h3>
            <p className="text-xs text-amber-300">{loadError}</p>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <Button onClick={() => navigate(`/dashboard/customer/items/${id}`)} variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 mr-1.5" />
              <span>Back to Item Details</span>
            </Button>
            <Button onClick={() => navigate('/dashboard/customer/items')} variant="gradient" size="sm">
              <span>View All Items</span>
            </Button>
          </div>
        </Card>
      ) : pickupSuccess ? (
        /* SUCCESS CONFIRMATION */
        <div className="max-w-xl mx-auto space-y-6 py-4 animate-in fade-in duration-300">
          <Card className="border-[#087F8C]/40 bg-gradient-to-b from-[#164E57] via-slate-900 to-slate-900 p-8 text-center space-y-6">
            <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-3xl bg-[#087F8C] text-[#9EDDE3] border border-[#087F8C]/30">
              <CheckCircle2 className="h-8 w-8" />
            </div>

            <div className="space-y-2">
              <Badge variant="emerald" className="text-xs px-3 py-1">
                Pickup Scheduled Successfully
              </Badge>
              <h1 className="text-2xl font-extrabold text-white">
                Collection Request Submitted
              </h1>
              <p className="text-xs sm:text-sm text-slate-400 max-w-sm mx-auto">
                An authorized collection agent will be dispatched to collect your {item.brand} {item.model || item.deviceType}.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-200 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500">Asset Tracking Code:</span>
                <span className="font-mono font-bold text-[#9EDDE3]">{item.wasteCode}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Pickup Address:</span>
                <span className="text-slate-200 font-medium truncate max-w-[200px]">{pickupSuccess.pickupAddress}</span>
              </div>
              {pickupSuccess.requestedPickupDate && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Requested Date:</span>
                  <span className="text-white font-medium">
                    {new Date(pickupSuccess.requestedPickupDate).toLocaleDateString()}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">Current Request Status:</span>
                <Badge variant="outline" className="border-amber-500/40 text-amber-400 bg-amber-500/10 text-[10px]">
                  {pickupSuccess.status}
                </Badge>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button
                onClick={() => navigate(`/dashboard/customer/items/${id}`)}
                variant="gradient"
                className="w-full sm:w-auto"
              >
                <span>View Updated Journey Timeline</span>
              </Button>
              <Button
                onClick={() => navigate('/dashboard/customer/items')}
                variant="outline"
                className="w-full sm:w-auto border-slate-200 text-slate-300"
              >
                <span>My Registered Items</span>
              </Button>
            </div>
          </Card>
        </div>
      ) : (
        /* PICKUP REQUEST FORM */
        <div className="max-w-xl mx-auto space-y-6">
          {/* Target Item Summary Header */}
          <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F8FAFC] text-slate-300">
                {item.deviceType === 'laptop' ? (
                  <Laptop className="h-5 w-5 text-cyan-400" />
                ) : (
                  <Smartphone className="h-5 w-5 text-[#9EDDE3]" />
                )}
              </div>
              <div>
                <div className="font-mono text-xs font-bold text-[#9EDDE3]">{item.wasteCode}</div>
                <div className="text-sm font-semibold text-white">{item.brand} {item.model || ''}</div>
              </div>
            </div>
            <Badge variant="outline" className="border-blue-500/40 text-blue-400 bg-blue-500/10 text-xs">
              Eligible for Pickup
            </Badge>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {submitError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-4 flex items-center gap-3 text-rose-300">
                <AlertCircle className="h-5 w-5 text-rose-400 shrink-0" />
                <span className="text-sm font-medium">{submitError}</span>
              </div>
            )}

            <Card className="bg-white border-slate-200">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-bold text-white flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#9EDDE3]" />
                  <span>Collection Location & Logistics</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Street Address */}
                <div className="space-y-1.5">
                  <Label htmlFor="address" className="text-xs font-semibold text-slate-200">
                    Pickup Street Address <span className="text-rose-400">*</span>
                  </Label>
                  <textarea
                    id="address"
                    rows={2}
                    placeholder="Enter complete building name, flat/room number, and street address..."
                    value={pickupAddress}
                    onChange={(e) => setPickupAddress(e.target.value)}
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F8C] ${
                      fieldErrors.pickupAddress ? 'border-rose-500' : 'border-slate-200'
                    }`}
                  />
                  {fieldErrors.pickupAddress && (
                    <p className="text-[11px] text-rose-400">{fieldErrors.pickupAddress}</p>
                  )}
                </div>

                {/* City & Postal Code */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="city" className="text-xs font-semibold text-slate-200">
                      City
                    </Label>
                    <Input
                      id="city"
                      type="text"
                      placeholder="e.g., Bengaluru, Mumbai, Delhi"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className={fieldErrors.city ? 'border-rose-500' : ''}
                    />
                    {fieldErrors.city && (
                      <p className="text-[11px] text-rose-400">{fieldErrors.city}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="postalCode" className="text-xs font-semibold text-slate-200">
                      Postal Code / PIN
                    </Label>
                    <Input
                      id="postalCode"
                      type="text"
                      placeholder="e.g., 560038"
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      className={fieldErrors.postalCode ? 'border-rose-500' : ''}
                    />
                    {fieldErrors.postalCode && (
                      <p className="text-[11px] text-rose-400">{fieldErrors.postalCode}</p>
                    )}
                  </div>
                </div>

                {/* Preferred Pickup Date */}
                <div className="space-y-1.5">
                  <Label htmlFor="date" className="text-xs font-semibold text-slate-200">
                    Preferred Collection Date <span className="text-slate-500 font-normal">(Optional)</span>
                  </Label>
                  <Input
                    id="date"
                    type="date"
                    min={todayString}
                    value={requestedPickupDate}
                    onChange={(e) => setRequestedPickupDate(e.target.value)}
                    className={fieldErrors.requestedPickupDate ? 'border-rose-500' : ''}
                  />
                  {fieldErrors.requestedPickupDate ? (
                    <p className="text-[11px] text-rose-400">{fieldErrors.requestedPickupDate}</p>
                  ) : (
                    <p className="text-[10px] text-slate-500">
                      Our dispatch hub operates Monday through Saturday, 9:00 AM to 6:00 PM.
                    </p>
                  )}
                </div>

                {/* Additional Instructions */}
                <div className="space-y-1.5">
                  <Label htmlFor="notes" className="text-xs font-semibold text-slate-200">
                    Special Dispatch Instructions <span className="text-slate-500 font-normal">(Optional)</span>
                  </Label>
                  <textarea
                    id="notes"
                    rows={2}
                    placeholder="Gate security code, nearby landmark, or preferred contact number..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className={`w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F8C] ${
                      fieldErrors.notes ? 'border-rose-500' : 'border-slate-200'
                    }`}
                  />
                  {fieldErrors.notes && (
                    <p className="text-[11px] text-rose-400">{fieldErrors.notes}</p>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Submit Action */}
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                onClick={() => navigate(`/dashboard/customer/items/${id}`)}
                variant="ghost"
                disabled={isSubmitting}
                className="text-slate-400 hover"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="gradient"
                disabled={isSubmitting}
                className="gap-2 font-semibold shadow-md shadow-[#087F8C]"
              >
                {isSubmitting ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-slate-950 border-t-transparent" />
                    <span>Scheduling Pickup...</span>
                  </>
                ) : (
                  <>
                    <Truck className="h-4 w-4" />
                    <span>Confirm Doorstep Pickup</span>
                  </>
                )}
              </Button>
            </div>
          </form>
        </div>
      )}
    </DashboardLayout>
  );
}
