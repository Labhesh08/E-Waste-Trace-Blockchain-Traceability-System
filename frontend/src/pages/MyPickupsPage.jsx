import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { 
  Truck, 
  MapPin, 
  Calendar, 
  ArrowRight, 
  PackageCheck, 
  Laptop, 
  Smartphone, 
  AlertCircle, 
  RotateCw,
  PlusCircle,
  Clock,
  UserCheck
} from 'lucide-react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';
import { api } from '../lib/api';

export function MyPickupsPage() {
  const navigate = useNavigate();

  const [pickups, setPickups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchPickups = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/pickup-requests/mine');
      if (res.data?.success) {
        setPickups(res.data.pickupRequests || []);
      }
    } catch (err) {
      console.error('Error fetching pickup requests:', err);
      setError(err.response?.data?.message || 'Failed to load your pickup requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPickups();
  }, []);

  const getStatusBadge = (status) => {
    switch (status) {
      case 'requested':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200">
            Awaiting Agent Assignment
          </span>
        );
      case 'assigned':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-cyan-50 text-cyan-800 border border-cyan-200">
            Agent Assigned
          </span>
        );
      case 'scheduled':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-blue-50 text-blue-800 border border-blue-200">
            Pickup Scheduled
          </span>
        );
      case 'collected':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-[#E4F1F2] text-[#164E57] border border-[#9ED0D5]">
            Collected by Recycler
          </span>
        );
      case 'cancelled':
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-rose-50 text-rose-800 border border-rose-200">
            Cancelled
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider bg-slate-100 text-slate-800 border border-slate-200">
            {status}
          </span>
        );
    }
  };

  return (
    <DashboardLayout
      currentRole="customer"
      title="My Pickup Requests"
      subtitle="Track doorstep e-waste collection dispatches, assigned field agents, and logistics custody handoffs."
      actions={
        <Button
          onClick={() => navigate('/dashboard/customer/items')}
          variant="outline"
          size="sm"
          className="border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-semibold"
        >
          <span>View All Registered Devices</span>
        </Button>
      }
    >
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 flex items-center justify-between text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
            <span className="text-sm font-medium">{error}</span>
          </div>
          <Button onClick={fetchPickups} variant="outline" size="sm" className="gap-1.5 border-rose-300 text-rose-800 hover:bg-rose-100">
            <RotateCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </Button>
        </div>
      )}

      {loading ? (
        <div className="p-16 text-center text-slate-500 rounded-xl border border-slate-200 bg-white">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-2 border-[#087F8C] border-t-transparent mb-3" />
          <p className="text-sm font-medium">Loading pickup requests...</p>
        </div>
      ) : pickups.length === 0 ? (
        <Card className="bg-white border-slate-200 text-center p-12 space-y-4 shadow-2xs">
          <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-2xl bg-[#E4F1F2] text-[#087F8C] border border-[#9ED0D5]">
            <Truck className="h-8 w-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">No Pickup Requests Yet</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              You haven't requested any doorstep collections. Schedule a pickup from your registered e-waste inventory.
            </p>
          </div>
          <Button
            onClick={() => navigate('/dashboard/customer/items')}
            variant="gradient"
            size="sm"
            className="gap-2 font-semibold shadow-2xs"
          >
            <PackageCheck className="h-4 w-4" />
            <span>View Registered Items</span>
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {pickups.map((pickup) => {
            const itemId = pickup.ewasteItemId || pickup.ewaste_item_id || pickup.id;
            const wasteCode = pickup.wasteCode || pickup.waste_code || 'EW-DEVICE';
            const address = pickup.pickupAddress || pickup.pickup_address || 'Customer Address Provided';
            const reqDate = pickup.requestedPickupDate || pickup.requested_pickup_date;
            const agentName = pickup.collectorName || pickup.collector_name;
            const vehicle = pickup.vehicleNumber || pickup.vehicle_number;

            return (
              <Card key={pickup.id} className="bg-white border-slate-200 hover:border-slate-300 transition-all p-4 sm:p-5 shadow-2xs">
                <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E4F1F2] text-[#087F8C] border border-[#9ED0D5]">
                      <Truck className="h-5 w-5" />
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-[#087F8C]">
                          {wasteCode}
                        </span>
                        {getStatusBadge(pickup.status)}
                      </div>

                      <h3 className="text-sm font-bold text-[#172033]">
                        {pickup.brand} {pickup.model || ''}
                      </h3>

                      <div className="flex items-center gap-1.5 text-xs text-slate-600">
                        <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{address}</span>
                      </div>

                      {reqDate && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                          <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>Requested for: <strong className="text-slate-900 font-semibold">{new Date(reqDate).toLocaleDateString()}</strong></span>
                        </div>
                      )}

                      {agentName && (
                        <div className="flex items-center gap-1.5 text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded px-2 py-0.5 mt-1">
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Assigned Agent: <strong>{agentName}</strong> {vehicle ? `(${vehicle})` : ''}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                    <Button
                      onClick={() => navigate(`/dashboard/customer/items/${itemId}`)}
                      variant="outline"
                      size="sm"
                      className="h-9 gap-1.5 text-xs font-semibold border-slate-300 text-slate-800 hover:bg-slate-50 hover:text-[#087F8C] hover:border-[#087F8C]/40 shadow-2xs transition-colors cursor-pointer"
                    >
                      <span>Inspect Journey</span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </DashboardLayout>
  );
}
