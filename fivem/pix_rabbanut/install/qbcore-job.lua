-- QBCore: להדביק בתוך QBShared.Jobs בקובץ qb-core/shared/jobs.lua
rabbanut = {
    label = 'רבנות', defaultDuty = true, offDutyPay = false,
    grades = {
        ['0'] = { name = 'משגיח מתלמד', payment = 50 },
        ['1'] = { name = 'משגיח כשרות', payment = 75 },
        ['2'] = { name = 'רב', payment = 100 },
        ['3'] = { name = 'רב ראשי', isboss = true, payment = 150 },
    },
},
shochet = {
    label = 'שוחט', defaultDuty = true, offDutyPay = false,
    grades = { ['0'] = { name = 'שוחט', payment = 50 } },
},
