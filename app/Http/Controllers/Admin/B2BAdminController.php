<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\CustomerGroup;
use App\Models\RfqRequest;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class B2BAdminController extends Controller
{
    public function accounts(Request $request)
    {
        $status = $request->query('status');
        $q = User::with('customerGroup')
            ->where('account_type', 'business')
            ->orderByDesc('id');
        if ($status) {
            $q->where('b2b_status', $status);
        }
        $accounts = $q->paginate(20);
        $groups = CustomerGroup::orderBy('discount_percent')->get();

        return view('backend.ecomercenext.b2b_accounts', compact('accounts', 'groups', 'status'));
    }

    public function updateAccount(Request $request, $id)
    {
        $user = User::findOrFail($id);
        $request->validate([
            'b2b_status' => 'required|in:pending,approved,rejected',
            'customer_group_id' => 'nullable|integer|exists:customer_groups,id',
        ]);
        $user->b2b_status = $request->input('b2b_status');
        $user->customer_group_id = $request->input('customer_group_id');
        $user->save();

        flash(translate('Business account updated successfully.'))->success();
        return back();
    }

    public function storeGroup(Request $request)
    {
        $request->validate([
            'name_en' => 'required|string|max:120',
            'discount_percent' => 'required|numeric|min:0|max:80',
            'min_order_amount' => 'nullable|numeric|min:0',
        ]);
        CustomerGroup::create([
            'name_en' => $request->input('name_en'),
            'name_ar' => $request->input('name_ar') ?: $request->input('name_en'),
            'slug' => Str::slug($request->input('name_en')) . '-' . Str::lower(Str::random(3)),
            'discount_percent' => (float) $request->input('discount_percent'),
            'min_order_amount' => (float) ($request->input('min_order_amount') ?: 0),
            'status' => true,
        ]);
        flash(translate('Customer group created.'))->success();
        return back();
    }

    public function rfqs()
    {
        $rfqs = RfqRequest::with('items')->latest()->paginate(20);
        return view('backend.ecomercenext.rfqs', compact('rfqs'));
    }

    public function updateRfq(Request $request, $id)
    {
        $rfq = RfqRequest::findOrFail($id);
        $request->validate([
            'status' => 'required|in:pending,quoted,approved,closed',
            'quoted_total' => 'nullable|numeric|min:0',
            'admin_response' => 'nullable|string|max:2000',
        ]);
        $rfq->status = $request->input('status');
        $rfq->quoted_total = $request->filled('quoted_total') ? (float) $request->input('quoted_total') : $rfq->quoted_total;
        $rfq->admin_response = $request->input('admin_response');
        $rfq->save();

        flash(translate('Quotation request updated.'))->success();
        return back();
    }
}
